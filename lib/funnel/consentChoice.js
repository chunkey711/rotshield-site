import { CONSENT_COOKIE } from '@/lib/consent';
import { CONSENT_EVENT } from './consent';
import { clearMetaCookies } from './meta';

const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

// Выбор в баннере (#65): кука на полгода и событие — воронка и пиксель подхватят без перезагрузки.
// Отказ тоже запоминаем, иначе баннер появлялся бы на каждом заходе.
export function saveConsent(choice) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${choice}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

// Отозвать или поменять выбор — так же просто, как дать: баннер появится снова.
// Заодно стираем, что ставилось с согласием: куки Meta и идентификатор PostHog.
// Открытая вкладка воронки увидит отзыв, когда снова получит фокус.
export function clearConsent() {
  document.cookie = `${CONSENT_COOKIE}=; Max-Age=0; Path=/`;
  clearMetaCookies();
  clearPostHogStorage();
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
