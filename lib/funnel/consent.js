import { useEffect, useState } from 'react';
import { CONSENT_COOKIE, isUnder16 } from '@/lib/consent';
import { readCookie } from './attribution';

// Кнопки выбора в политике (#65) пишут куку и шлют это событие — воронка подхватывает выбор без перезагрузки.
export const CONSENT_EVENT = 'rotshield:consent';

export function hasConsent() {
  return readCookie(CONSENT_COOKIE) === 'granted';
}

// Для сервера — выбор как есть: granted | denied | null (ещё не выбирал).
export function consentChoice() {
  const value = readCookie(CONSENT_COOKIE);
  return value === 'granted' || value === 'denied' ? value : null;
}

// Можно ли рекламные события: не Under 16, нет явного отказа (в любой стране —
// вне EEA это право возразить, Art. 21) и, если страна требует, есть согласие.
// consentRequired считает сервер по гео-заголовку Vercel и отдаёт странице.
// Пока кука не прочитана (первый рендер) — нельзя, чтобы пиксель не успел загрузиться
// у отказавшегося. Выбор могли поменять в другой вкладке (политика открывается
// в новой) — перечитываем куку, когда вкладка воронки снова в фокусе.
export function useAdsAllowed(consentRequired, answers) {
  const [choice, setChoice] = useState(undefined);
  useEffect(() => {
    const sync = () => setChoice(consentChoice());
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
  if (choice === undefined || choice === 'denied' || isUnder16(answers)) return false;
  return !consentRequired || choice === 'granted';
}
