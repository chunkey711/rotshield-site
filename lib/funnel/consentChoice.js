import { CONSENT_COOKIE } from '@/lib/consent';
import { CONSENT_EVENT } from './consent';
import { clearMetaCookies } from './meta';

const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

// Выбор в баннере или в политике (#65): кука на полгода и событие — воронка и пиксель
// подхватят без перезагрузки. Отказ тоже запоминаем: иначе баннер появлялся бы на
// каждом заходе, а вне EEA отказ и есть возражение (Art. 21). При отказе стираем,
// что ставилось раньше: куки Meta и идентификатор PostHog. Открытая вкладка воронки
// увидит отказ, когда снова получит фокус, и сообщит серверу.
export function saveConsent(choice) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${choice}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  if (choice === 'denied') {
    clearMetaCookies();
    clearPostHogStorage();
  }
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

function clearPostHogStorage() {
  const domain = window.location.hostname.split('.').slice(-2).join('.');
  for (const name of document.cookie.split('; ').map((pair) => pair.split('=')[0])) {
    if (!name.startsWith('ph_')) continue;
    document.cookie = `${name}=; Max-Age=0; Path=/`;
    document.cookie = `${name}=; Max-Age=0; Path=/; Domain=.${domain}`;
  }
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith('ph_')) window.localStorage.removeItem(key);
    }
  } catch {}
}
