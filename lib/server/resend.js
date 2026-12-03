import { requireEnv } from './env';
import { WELCOME_SUBJECT, welcomeHtml, welcomeText } from './welcomeEmail';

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
      subject: WELCOME_SUBJECT,
      html: welcomeHtml(to),
      text: welcomeText(to),
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend: ${response.status} ${await response.text()}`);
  }
}
