import { NextResponse } from 'next/server';
import { requireEnv } from '@/lib/server/env';
import { isValidPaddleSignature, paddleApi } from '@/lib/server/paddle';
import { sendWelcomeEmail } from '@/lib/server/resend';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Первая покупка на сайте (триал тоже: это transaction.completed на $0) → аккаунт Supabase
// с rc_app_user_id = id лида → письмо «скачай и войди». Сам Pro в RevenueCat кладёт его
// интеграция с Paddle, здесь только вход. Paddle шлёт дубли и не держит порядок, поэтому
// каждый шаг безопасно повторять; ошибка → 500 → Paddle повторит доставку.
export async function POST(request) {
  const raw = await request.text();
  const signature = request.headers.get('paddle-signature');
  if (!isValidPaddleSignature(raw, signature, requireEnv('PADDLE_WEBHOOK_SECRET'))) {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  const event = JSON.parse(raw);
  const transaction = event.data;
  // Аккаунт Paddle общий со Scalemate. Продления (origin subscription_recurring) нужны только
  // для Conversions API (#67).
  const isFirstRotshieldPurchase =
    event.event_type === 'transaction.completed' &&
    transaction?.custom_data?.app === 'rotshield' &&
    transaction.origin === 'web';
  if (!isFirstRotshieldPurchase) return ok();

  const leadId = transaction.custom_data.rc_app_user_id;
  if (!UUID_PATTERN.test(leadId ?? '')) {
    console.warn('paddle webhook: bad rc_app_user_id', { leadId, transaction: transaction.id });
    return ok();
  }

  const db = supabaseAdmin();
  const { data: lead, error } = await db.from('leads').select('*').eq('id', leadId).maybeSingle();
  if (error) throw error;
  if (!lead) {
    console.warn('paddle webhook: unknown lead', { leadId, transaction: transaction.id });
    return ok();
  }

  await activatePurchase(db, lead, transaction);
  return ok();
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

  // TODO(#67): StartTrial / Purchase в Conversions API.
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
