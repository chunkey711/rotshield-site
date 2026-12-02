import { NextResponse } from 'next/server';
import { paddleApi } from '@/lib/server/paddle';
import { clearRevenueCatEmail } from '@/lib/server/revenuecat';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';

const CANCELLABLE_STATUSES = new Set(['active', 'trialing', 'past_due']);

// Удаление аккаунта из Settings приложения (Apple 5.1.1(v)).
// Порядок: сначала Paddle и RevenueCat, потом база. Если внешний шаг упал, ничего не удалено
// и запрос можно повторить: отмена подписки и очистка email идемпотентны.
export async function POST(request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return fail('unauthorized', 401);

  const db = supabaseAdmin();
  const { data, error: authError } = await db.auth.getUser(token);
  const user = data?.user;
  if (authError || !user) return fail('unauthorized', 401);

  const leads = await findLeads(db, user);
  const purchases = leads.filter((lead) => lead.paddle_subscription_id);

  let manageUrl = null;
  try {
    // Решение 30.11: после удаления войти нельзя, поэтому подписка не продлевается.
    for (const subscriptionId of unique(purchases.map((lead) => lead.paddle_subscription_id))) {
      await cancelAtPeriodEnd(subscriptionId);
    }
    manageUrl = await portalUrl(purchases);

    const rcAppUserIds = unique([user.app_metadata?.rc_app_user_id, ...purchases.map((lead) => lead.id)]);
    for (const appUserId of rcAppUserIds) await clearRevenueCatEmail(appUserId);
  } catch (error) {
    console.error('account delete: external step failed', { user: user.id, error: error.message });
    return fail('upstream_error', 502);
  }

  if (leads.length > 0) {
    const { error } = await db.from('leads').delete().in('id', leads.map((lead) => lead.id));
    if (error) throw error;
  }
  const { error: deleteError } = await db.auth.admin.deleteUser(user.id);
  if (deleteError) throw deleteError;

  return NextResponse.json({
    deleted: true,
    subscription: purchases.length > 0 ? 'cancels_at_period_end' : 'none',
    manage_url: manageUrl,
  });
}

async function findLeads(db, user) {
  const [byUser, byEmail] = await Promise.all([
    db.from('leads').select('id, paddle_customer_id, paddle_subscription_id').eq('user_id', user.id),
    db.from('leads').select('id, paddle_customer_id, paddle_subscription_id').eq('email', user.email.toLowerCase()),
  ]);
  if (byUser.error) throw byUser.error;
  if (byEmail.error) throw byEmail.error;
  const byId = new Map([...byUser.data, ...byEmail.data].map((lead) => [lead.id, lead]));
  return [...byId.values()];
}

async function cancelAtPeriodEnd(subscriptionId) {
  const subscription = await paddleApi(`/subscriptions/${subscriptionId}`);
  if (!CANCELLABLE_STATUSES.has(subscription.status)) return;
  if (subscription.scheduled_change?.action === 'cancel') return;
  await paddleApi(`/subscriptions/${subscriptionId}/cancel`, {
    method: 'POST',
    body: { effective_from: 'next_billing_period' },
  });
}

// Ссылка на кабинет Paddle: человек видит, что подписка не продлится, и может скачать чеки.
async function portalUrl(purchases) {
  const customerId = purchases.find((lead) => lead.paddle_customer_id)?.paddle_customer_id;
  if (!customerId) return null;
  const session = await paddleApi(`/customers/${customerId}/portal-sessions`, {
    method: 'POST',
    body: { subscription_ids: unique(purchases.map((lead) => lead.paddle_subscription_id)) },
  });
  return session.urls.general.overview;
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function fail(code, status) {
  return NextResponse.json({ error: code }, { status });
}
