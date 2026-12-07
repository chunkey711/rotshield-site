import { NextResponse, after } from 'next/server';
import { requireEnv } from '@/lib/server/env';
import { isValidPaddleSignature, paddleApi } from '@/lib/server/paddle';
import { leadAllowsMeta, sendMetaEvent } from '@/lib/server/meta';
import { sendWelcomeEmail } from '@/lib/server/resend';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Старше 7 дней Meta отвергает весь запрос — такое событие (поздний повтор Paddle) не шлём.
const META_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Первая покупка на сайте (триал тоже: это transaction.completed на $0) → аккаунт Supabase
// с rc_app_user_id = id лида → письмо «скачай и войди». Сам Pro в RevenueCat кладёт его
// интеграция с Paddle, здесь только вход и события Conversions API (#67). Paddle шлёт дубли
// и не держит порядок, поэтому каждый шаг безопасно повторять; ошибка → 500 → Paddle повторит.
export async function POST(request) {
  const raw = await request.text();
  const signature = request.headers.get('paddle-signature');
  if (!isValidPaddleSignature(raw, signature, requireEnv('PADDLE_WEBHOOK_SECRET'))) {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  const event = JSON.parse(raw);
  const transaction = event.data;
  if (event.event_type !== 'transaction.completed' || !transaction) return ok();

  // Аккаунт Paddle общий со Scalemate: первую покупку узнаём по custom_data.app,
  // продление — по подписке, которая есть у нашего лида.
  if (transaction.origin === 'web' && transaction.custom_data?.app === 'rotshield') {
    await handleFirstPurchase(transaction);
  } else if (transaction.origin === 'subscription_recurring' && transaction.subscription_id) {
    await handleRenewal(transaction);
  }
  return ok();
}

async function handleFirstPurchase(transaction) {
  const leadId = transaction.custom_data.rc_app_user_id;
  if (!UUID_PATTERN.test(leadId ?? '')) {
    console.warn('paddle webhook: bad rc_app_user_id', { leadId, transaction: transaction.id });
    return;
  }

  const db = supabaseAdmin();
  const { data: lead, error } = await db.from('leads').select('*').eq('id', leadId).maybeSingle();
  if (error) throw error;
  if (!lead) {
    console.warn('paddle webhook: unknown lead', { leadId, transaction: transaction.id });
    return;
  }

  await activatePurchase(db, lead, transaction);
  // После активации, после ответа и без throw: вход в приложение важнее рекламной
  // статистики, Paddle ждёт ответа 5 с, а постоянная ошибка Meta (токен) иначе
  // держала бы вебхук в вечных повторах.
  after(() => reportToMeta(lead, transaction, 'website'));
}

// Продления и первое списание после триала нужны только Conversions API (#67).
async function handleRenewal(transaction) {
  const { data: lead, error } = await supabaseAdmin()
    .from('leads')
    .select('*')
    .eq('paddle_subscription_id', transaction.subscription_id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!lead) return; // подписка Scalemate или не из воронки
  after(() => reportToMeta(lead, transaction, 'system_generated'));
}

// $0 — начало триала, больше нуля — деньги. event_id = id транзакции: повторная
// доставка вебхука даст тот же id, Meta отбросит дубль.
async function reportToMeta(lead, transaction, actionSource) {
  if (!leadAllowsMeta(lead)) return;
  const time = transaction.billed_at ?? transaction.updated_at ?? new Date().toISOString();
  if (Date.now() - new Date(time).getTime() > META_MAX_AGE_MS) return;

  // Без налога: Paddle собирает его как Merchant of Record, это не наша выручка.
  // Суммы в центах строкой; цены только в USD, нулевой десятичности нет.
  const totals = transaction.details?.totals ?? {};
  const total = (Number(totals.total ?? 0) - Number(totals.tax ?? 0)) / 100;
  const currency = transaction.currency_code;
  await sendMetaEvent({
    name: total > 0 ? 'Purchase' : 'StartTrial',
    id: transaction.id,
    time,
    actionSource,
    user: {
      email: lead.email,
      fbc: lead.fbc,
      fbp: lead.fbp,
      ip: lead.client_ip,
      userAgent: lead.client_user_agent,
    },
    customData: { value: total, currency },
  });
}

async function activatePurchase(db, lead, transaction) {
  // В вебхуке только customer_id; email берём у Paddle — на него пришёл чек.
  const { customer } = await paddleApi(`/transactions/${transaction.id}?include=customer`);
  const email = customer.email.toLowerCase();
  const userId = await ensureUser(db, email, lead.id);

  const { error } = await db
    .from('leads')
    .update({
      purchased_at: lead.purchased_at ?? transaction.billed_at ?? new Date().toISOString(),
      paddle_customer_id: transaction.customer_id,
      paddle_subscription_id: transaction.subscription_id,
      paddle_transaction_id: transaction.id,
      user_id: userId,
    })
    .eq('id', lead.id);
  if (error) throw error;

  if (!lead.welcome_sent_at) {
    await sendWelcomeEmail({ to: email, leadId: lead.id });
    const { error: markError } = await db
      .from('leads')
      .update({ welcome_sent_at: new Date().toISOString() })
      .eq('id', lead.id);
    if (markError) throw markError;
  }
}

// Аккаунт только у купивших. Повторная покупка тем же email перезаписывает rc_app_user_id:
// побеждает последняя покупка, приложение подхватит новый ID при следующем входе.
async function ensureUser(db, email, rcAppUserId) {
  const created = await db.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { rc_app_user_id: rcAppUserId },
  });
  if (!created.error) return created.data.user.id;
  if (created.error.code !== 'email_exists') throw created.error;

  const { data: userId, error } = await db.rpc('auth_user_id_by_email', { p_email: email });
  if (error) throw error;
  if (!userId) throw new Error(`email_exists but no auth user for ${email}`);

  const { error: updateError } = await db.auth.admin.updateUserById(userId, {
    app_metadata: { rc_app_user_id: rcAppUserId },
  });
  if (updateError) throw updateError;
  return userId;
}

function ok() {
  return NextResponse.json({ ok: true });
}
