import { APP_STORE_URL } from '@/lib/links';
import { requireEnv } from './env';

const FROM = 'Rotshield <no-reply@rotshield.app>';

// Письмо после покупки на сайте. Idempotency-Key не даёт Resend отправить его второй раз,
// даже если повторный вебхук Paddle придёт раньше, чем мы отметили отправку в базе.
export async function sendWelcomeEmail({ to, leadId }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${requireEnv('RESEND_API_KEY')}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `welcome/${leadId}`,
    },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      subject: 'Your Rotshield Pro is ready',
      html: welcomeHtml(to),
      text: welcomeText(to),
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend: ${response.status} ${await response.text()}`);
  }
}

function welcomeHtml(email) {
  return `<h2>Your Rotshield Pro is ready</h2>
<p>Thanks for subscribing. Two steps to start:</p>
<ol>
  <li><a href="${APP_STORE_URL}">Download Rotshield from the App Store</a>.</li>
  <li>Open the app and sign in with <b>${escapeHtml(email)}</b>. We'll email you a 6-digit code.</li>
</ol>
<p>Pro unlocks as soon as you sign in.</p>`;
}

function welcomeText(email) {
  return `Your Rotshield Pro is ready.

1. Download Rotshield from the App Store: ${APP_STORE_URL}
2. Open the app and sign in with ${email}. We'll email you a 6-digit code.

Pro unlocks as soon as you sign in.`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
