import { APP_STORE_URL, SITE_URL } from '../links.js';

// Письмо после покупки на сайте. Вёрстка таблицами и инлайн-стилями: Gmail вырезает <style>
// частично, Outlook не знает flex. Цвета — токены сайта (app/globals.css). Тёмная тема — через
// prefers-color-scheme: её понимают Apple Mail и iOS Mail, Gmail перекрашивает сам.
// Шрифты сайта подгружаются там, где клиент умеет (Apple Mail), иначе Georgia и системный sans.

const DISPLAY = "Spectral, Georgia, 'Times New Roman', serif";
const BODY = "Mulish, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

const SUPPORT_URL = `${SITE_URL}/support/`;
const ICON_URL = `${SITE_URL}/icon.png`;

export const WELCOME_SUBJECT = 'Your Rotshield Pro is ready';

export function welcomeHtml(email) {
  const safeEmail = escapeHtml(email);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${WELCOME_SUBJECT}</title>
<link href="https://fonts.googleapis.com/css2?family=Mulish:wght@400;700&family=Spectral:wght@600&display=swap" rel="stylesheet">
<style>
  @media (prefers-color-scheme: dark) {
    .bg { background: #0a0b0c !important; }
    .card { background: #1b1f23 !important; }
    .text { color: #fffdf7 !important; }
    .muted { color: #c3cad1 !important; }
    .faint, .faint a { color: #8f979f !important; }
    .accent { color: #ffb03a !important; }
    .num { background: #ffb03a !important; color: #0a0b0c !important; }
    .chip { background: #23272b !important; }
    .chip a { color: #fffdf7 !important; }
    .btn { background: #fffdf7 !important; }
    .btn a { color: #0a0b0c !important; }
    .rule { border-color: rgba(255, 253, 247, 0.12) !important; }
  }
  @media (max-width: 600px) {
    .card { padding: 32px 22px !important; }
    .h1 { font-size: 30px !important; line-height: 36px !important; }
  }
</style>
</head>
<body class="bg" style="margin:0; padding:0; background:#faf7ef; -webkit-text-size-adjust:100%;">
<div style="display:none; max-height:0; overflow:hidden; opacity:0; mso-hide:all;">Download the app and sign in with ${safeEmail}. Pro unlocks right away.</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#faf7ef;">
  <tr>
    <td align="center" style="padding:40px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">

        <tr>
          <td style="padding:0 4px 20px;">
            <img src="${ICON_URL}" width="40" height="40" alt="" style="display:inline-block; vertical-align:middle; border:0; border-radius:10px;">
            <span class="text" style="display:inline-block; vertical-align:middle; padding-left:10px; font:700 17px/24px ${BODY}; color:#0b0b0c;">Rotshield</span>
          </td>
        </tr>

        <tr>
          <td class="card" style="background:#ffffff; border-radius:24px; padding:40px 36px;">

            <p class="accent" style="margin:0 0 12px; font:700 12px/16px ${BODY}; letter-spacing:0.12em; text-transform:uppercase; color:#8f5a20;">Pro is active</p>
            <h1 class="text h1" style="margin:0 0 12px; font:600 34px/40px ${DISPLAY}; letter-spacing:-0.01em; color:#0b0b0c;">Your Rotshield Pro is ready.</h1>
            <p class="muted" style="margin:0 0 32px; font:400 16px/24px ${BODY}; color:#3a362f;">Thanks for subscribing. Two quick steps and you're in.</p>

            ${step(1, 'Get the app', `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;">
                <tr>
                  <td class="btn" style="background:#0b0b0c; border-radius:999px;">
                    <a href="${APP_STORE_URL}" style="display:inline-block; padding:14px 26px; font:700 15px/20px ${BODY}; color:#faf7ef; text-decoration:none;">Download on the App Store</a>
                  </td>
                </tr>
              </table>`)}

            ${step(2, 'Sign in with this email', `
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;">
                <tr>
                  <td class="chip" style="background:#efede8; border-radius:14px; padding:14px 16px; word-break:break-all;">
                    <a href="mailto:${safeEmail}" style="font:700 16px/22px ${BODY}; color:#0b0b0c; text-decoration:none;">${safeEmail}</a>
                  </td>
                </tr>
              </table>
              <p class="faint" style="margin:10px 0 0; font:400 14px/20px ${BODY}; color:#5f594f;">We'll send a 6-digit code to it. No password needed.</p>`)}

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr><td class="rule" style="border-top:1px solid rgba(11, 11, 12, 0.1); padding-top:20px;">
                <p class="muted" style="margin:0; font:400 15px/22px ${BODY}; color:#3a362f;">Pro unlocks the moment you sign in. Your receipt comes in a separate email from Paddle, our payment provider.</p>
              </td></tr>
            </table>

          </td>
        </tr>

        <tr>
          <td class="faint" style="padding:24px 4px 0; font:400 13px/20px ${BODY}; color:#5f594f;">
            Questions? <a href="${SUPPORT_URL}" style="color:#5f594f; text-decoration:underline;">We're here to help</a>.<br>
            You're getting this because you subscribed to Rotshield Pro at rotshield.app.
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

export function welcomeText(email) {
  return `Your Rotshield Pro is ready.

Thanks for subscribing. Two quick steps and you're in:

1. Get the app: ${APP_STORE_URL}
2. Sign in with ${email}. We'll send a 6-digit code to it. No password needed.

Pro unlocks the moment you sign in. Your receipt comes in a separate email from Paddle, our payment provider.

Questions? ${SUPPORT_URL}`;
}

function step(number, title, body) {
  return `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:28px;">
              <tr>
                <td width="40" valign="top" style="width:40px; padding-top:1px;">
                  <div class="num" style="width:28px; height:28px; border-radius:14px; background:#c87a1e; color:#ffffff; font:700 14px/28px ${BODY}; text-align:center;">${number}</div>
                </td>
                <td valign="top">
                  <p class="text" style="margin:0; font:700 17px/30px ${BODY}; color:#0b0b0c;">${title}</p>
                  ${body}
                </td>
              </tr>
            </table>`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
