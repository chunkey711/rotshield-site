import { requireEnv } from './env';

const PROJECT_ID = 'projbccedfba';

// Стираем email клиента при удалении аккаунта. Клиента целиком не удаляем:
// это стирает историю выручки в RevenueCat. 404 — клиента в RC нет, стирать нечего.
export async function clearRevenueCatEmail(appUserId) {
  const response = await fetch(
    `https://api.revenuecat.com/v2/projects/${PROJECT_ID}/customers/${encodeURIComponent(appUserId)}/attributes`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${requireEnv('REVENUECAT_SECRET_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ attributes: [{ name: '$email', value: null }] }),
    },
  );
  if (!response.ok && response.status !== 404) {
    throw new Error(`RevenueCat: ${response.status} ${await response.text()}`);
  }
}
