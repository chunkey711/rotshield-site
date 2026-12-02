import { createHmac, timingSafeEqual } from 'node:crypto';
import { requireEnv } from './env';

const API_BASE = {
  sandbox: 'https://sandbox-api.paddle.com',
  production: 'https://api.paddle.com',
};

// Запас на расхождение часов и повторную доставку; проверка ts в доках Paddle необязательная.
const SIGNATURE_TOLERANCE_SECONDS = 300;

export async function paddleApi(path, { method = 'GET', body } = {}) {
  const base = API_BASE[requireEnv('PADDLE_ENV')];
  if (!base) throw new Error('PADDLE_ENV must be sandbox or production');

  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${requireEnv('PADDLE_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) {
    const error = new Error(`Paddle ${method} ${path}: ${response.status} ${payload.error?.code}`);
    error.code = payload.error?.code;
    throw error;
  }
  return payload.data;
}

// Paddle-Signature: ts=<unix>;h1=<hex>[;h1=<hex> при ротации секрета].
// Подписано HMAC-SHA256 от `${ts}:${сырое тело}`, поэтому тело нельзя парсить до проверки.
export function isValidPaddleSignature(rawBody, header, secret, now = Date.now()) {
  if (!header) return false;

  const parts = header.split(';').map((part) => part.split('='));
  const ts = parts.find(([key]) => key === 'ts')?.[1];
  const signatures = parts.filter(([key]) => key === 'h1').map(([, value]) => value);
  if (!ts || signatures.length === 0) return false;
  if (Math.abs(now / 1000 - Number(ts)) > SIGNATURE_TOLERANCE_SECONDS) return false;

  const expected = createHmac('sha256', secret).update(`${ts}:${rawBody}`).digest();
  return signatures.some((signature) => {
    const actual = Buffer.from(signature, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}
