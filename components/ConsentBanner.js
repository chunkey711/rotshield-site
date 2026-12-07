'use client';

import { useEffect, useState } from 'react';
import { CONSENT_COOKIE } from '@/lib/consent';
import { readCookie } from '@/lib/funnel/attribution';
import { CONSENT_EVENT } from '@/lib/funnel/consent';
import { saveConsent } from '@/lib/funnel/consentChoice';
import styles from './ConsentBanner.module.css';

// Только там, где страна требует согласия (EEA/UK/CH, решает сервер), и пока выбора нет.
// До выбора пиксель Meta, CAPI и PostHog на сайте молчат (#65, #67).
export function ConsentBanner({ required }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!required) return;
    const sync = () => setOpen(!readCookie(CONSENT_COOKIE));
    sync();
    // Выбор сбросили в другой вкладке (кнопка в политике) — баннер вернётся, когда
    // вкладка воронки снова в фокусе, иначе согласиться заново было бы негде.
    window.addEventListener(CONSENT_EVENT, sync);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener(CONSENT_EVENT, sync);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [required]);

  if (!open) return null;
  return (
    <div className={styles.banner} role="region" aria-label="Cookie choices">
      <div className={styles.card}>
        <p className={styles.text}>
          With your OK, we use cookies and similar tech from Meta and PostHog to measure our ads and see where the
          quiz loses people. Saying no changes nothing in the quiz.{' '}
          <a href="/privacy/#this-website" target="_blank" rel="noopener">
            Privacy Policy
          </a>
        </p>
        <div className={styles.actions}>
          <button type="button" className="pill pill--secondary" onClick={() => saveConsent('denied')}>
            Reject
          </button>
          <button type="button" className="pill pill--primary" onClick={() => saveConsent('granted')}>
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}

// Для политики: поменять выбор так же просто, как сделать.
export function ConsentSettingsButton() {
  const [cleared, setCleared] = useState(false);
  return (
    <button
      type="button"
      className="pill pill--secondary"
      onClick={async () => {
        const { clearConsent } = await import('@/lib/funnel/consentChoice');
        clearConsent();
        setCleared(true);
      }}
    >
      {cleared ? 'Choice cleared — you will be asked again' : 'Change cookie choice'}
    </button>
  );
}
