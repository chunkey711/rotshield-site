import { CONSENT_COOKIE } from '@/lib/consent';
import { CONSENT_EVENT } from './consent';

const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

// Выбор в баннере (#65): кука на полгода и событие — воронка и пиксель подхватят без перезагрузки.
// Отказ тоже запоминаем, иначе баннер появлялся бы на каждом заходе.
export function saveConsent(choice) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${choice}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

// Отозвать или поменять выбор — так же просто, как дать: баннер появится снова.
export function clearConsent() {
  document.cookie = `${CONSENT_COOKIE}=; Max-Age=0; Path=/`;
  window.dispatchEvent(new Event(CONSENT_EVENT));
}
