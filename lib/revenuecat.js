// RevenueCat API helpers

const REVENUECAT_API_BASE = 'https://api.revenuecat.com/v1';

// Clear $email attribute from RevenueCat subscriber
// Used during account deletion to remove PII while keeping revenue history
export async function clearRevenueCatEmail(appUserId) {
  const apiKey = process.env.REVENUECAT_SECRET_KEY;

  if (!apiKey) {
    throw new Error('REVENUECAT_SECRET_KEY environment variable is not set');
  }

  const response = await fetch(
    `${REVENUECAT_API_BASE}/subscribers/${encodeURIComponent(appUserId)}/attributes`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        attributes: {
          $email: {
            value: null,
          },
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`RevenueCat API error: ${response.status} ${errorText}`);
  }

  return response.json();
}
