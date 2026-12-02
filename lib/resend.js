// Send welcome email via Resend with idempotency
export async function sendWelcomeEmail(leadId, email) {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error('RESEND_API_KEY environment variable is not set');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `welcome/${leadId}`,
    },
    body: JSON.stringify({
      from: 'Rotshield <no-reply@rotshield.app>',
      to: [email],
      subject: 'Your Rotshield Pro is ready!',
      html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 32px; background: #f5f5f5;">
  <div style="max-width: 480px; margin: 0 auto; background: white; border-radius: 16px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <h1 style="font-size: 24px; margin: 0 0 16px;">Welcome to Rotshield Pro! 🧠</h1>

    <p style="font-size: 16px; line-height: 1.5; color: #333; margin: 0 0 16px;">
      Thank you for your purchase. Your subscription is now active.
    </p>

    <p style="font-size: 16px; line-height: 1.5; color: #333; margin: 0 0 24px;">
      Download the app and sign in with this email to unlock Pro features:
    </p>

    <div style="background: #f0f0f0; padding: 12px 16px; border-radius: 8px; font-family: monospace; font-size: 16px; margin: 0 0 24px;">
      ${email}
    </div>

    <a href="https://apps.apple.com/app/rotshield/id6670175056" style="display: inline-block; background: #000; color: white; text-decoration: none; padding: 14px 28px; border-radius: 12px; font-size: 16px; font-weight: 500;">
      Download Rotshield
    </a>

    <p style="font-size: 14px; line-height: 1.5; color: #666; margin: 24px 0 0;">
      If you have any questions, reply to this email or visit <a href="https://www.rotshield.app/support/" style="color: #000;">rotshield.app/support</a>.
    </p>
  </div>
</body>
</html>
      `.trim(),
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Resend API error: ${response.status} ${errorText}`);
  }

  return response.json();
}
