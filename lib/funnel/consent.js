import { useEffect, useState } from 'react';
import { CONSENT_COOKIE, isUnder16 } from '@/lib/consent';
import { readCookie } from './attribution';

// Баннер согласия (#65) пишет куку и шлёт это событие — воронка подхватывает выбор без перезагрузки.
export const CONSENT_EVENT = 'rotshield:consent';

export function hasConsent() {
  return readCookie(CONSENT_COOKIE) === 'granted';
}

// Для сервера — выбор как есть: granted | denied | null (ещё не выбирал).
export function consentChoice() {
  const value = readCookie(CONSENT_COOKIE);
  return value === 'granted' || value === 'denied' ? value : null;
}

// Можно ли рекламные события: не Under 16 и, если страна требует, есть согласие.
// consentRequired считает сервер по гео-заголовку Vercel и отдаёт странице.
// Согласие могли отозвать в другой вкладке (политика открывается в новой) —
// перечитываем куку, когда вкладка воронки снова в фокусе.
export function useAdsAllowed(consentRequired, answers) {
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    const sync = () => setConsent(hasConsent());
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener(CONSENT_EVENT, sync);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return !isUnder16(answers) && (!consentRequired || consent);
}
