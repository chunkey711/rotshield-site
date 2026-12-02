import crypto from 'crypto';

// Verify Paddle webhook signature
// Signature format: ts=<timestamp>;h1=<hmac>
// HMAC is computed as: HMAC-SHA256(ts + ":" + rawBody, webhookSecret)
export function verifyPaddleSignature(signature, rawBody, webhookSecret) {
  if (!signature || !rawBody || !webhookSecret) {
    return false;
  }

  // Parse signature header
  const parts = signature.split(';');
  const tsMatch = parts.find((p) => p.startsWith('ts='));
  const h1Match = parts.find((p) => p.startsWith('h1='));

  if (!tsMatch || !h1Match) {
    return false;
  }

  const ts = tsMatch.slice(3);
  const h1 = h1Match.slice(3);

  // Verify timestamp is within 5 minutes to prevent replay attacks
  const timestampMs = parseInt(ts, 10) * 1000;
  const now = Date.now();
  const maxAge = 5 * 60 * 1000; // 5 minutes

  if (isNaN(timestampMs) || Math.abs(now - timestampMs) > maxAge) {
    console.warn('Paddle webhook timestamp too old or invalid:', ts);
    return false;
  }

  // Compute expected HMAC
  const payload = `${ts}:${rawBody}`;
  const expectedHmac = crypto
    .createHmac('sha256', webhookSecret)
    .update(payload)
    .digest('hex');

  // Constant-time comparison
  try {
    return crypto.timingSafeEqual(Buffer.from(h1), Buffer.from(expectedHmac));
  } catch {
    return false;
  }
}

// Paddle API client for fetching transaction details
const PADDLE_API_BASE = {
  sandbox: 'https://sandbox-api.paddle.com',
  production: 'https://api.paddle.com',
};

export async function getPaddleTransaction(transactionId) {
  const env = process.env.PADDLE_ENV || 'sandbox';
  const apiKey = process.env.PADDLE_API_KEY;

  if (!apiKey) {
    throw new Error('PADDLE_API_KEY environment variable is not set');
  }

  const baseUrl = PADDLE_API_BASE[env] || PADDLE_API_BASE.sandbox;
  const response = await fetch(
    `${baseUrl}/transactions/${transactionId}?include=customer`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Paddle API error: ${response.status} ${errorText}`);
  }

  return response.json();
}

// Cancel subscription at end of billing period
export async function cancelPaddleSubscription(subscriptionId) {
  const env = process.env.PADDLE_ENV || 'sandbox';
  const apiKey = process.env.PADDLE_API_KEY;

  if (!apiKey) {
    throw new Error('PADDLE_API_KEY environment variable is not set');
  }

  const baseUrl = PADDLE_API_BASE[env] || PADDLE_API_BASE.sandbox;
  const response = await fetch(`${baseUrl}/subscriptions/${subscriptionId}/cancel`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      effective_from: 'next_billing_period',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Paddle cancel subscription error: ${response.status} ${errorText}`);
  }

  return response.json();
}

// Create a customer portal session for managing subscription
export async function createPaddlePortalSession(customerId) {
  const env = process.env.PADDLE_ENV || 'sandbox';
  const apiKey = process.env.PADDLE_API_KEY;

  if (!apiKey) {
    throw new Error('PADDLE_API_KEY environment variable is not set');
  }

  const baseUrl = PADDLE_API_BASE[env] || PADDLE_API_BASE.sandbox;
  const response = await fetch(`${baseUrl}/customers/${customerId}/portal-sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Paddle portal session error: ${response.status} ${errorText}`);
  }

  return response.json();
}
