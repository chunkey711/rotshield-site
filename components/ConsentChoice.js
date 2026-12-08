'use client';

import { useEffect, useState } from 'react';
import { CONSENT_COOKIE } from '@/lib/consent';
import { readCookie } from '@/lib/funnel/attribution';
import { CONSENT_EVENT } from '@/lib/funnel/consent';
import { saveConsent } from '@/lib/funnel/consentChoice';
import styles from './ConsentChoice.module.css';

// Выбор в политике — единственное место, где он делается: баннера нет (решение
// 08.12, реклама идёт только на US). В EEA/UK/CH без «Allow» ничего не работает,
// в остальных странах «Don't allow» — возражение (Art. 21).
export function ConsentChoice() {
  const [choice, setChoice] = useState(null);
  useEffect(() => {
    const sync = () => setChoice(readCookie(CONSENT_COOKIE) ?? null);
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  const status =
    choice === 'granted' ? 'You allowed it.' : choice === 'denied' ? 'You turned it off.' : 'You have not chosen yet.';
  return (
    <div className={styles.choice}>
      <p className={styles.status} aria-live="polite">
        {status}
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className="pill pill--secondary"
          aria-pressed={choice === 'denied'}
          onClick={() => saveConsent('denied')}
        >
          Don't allow
        </button>
        <button
          type="button"
          className="pill pill--primary"
          aria-pressed={choice === 'granted'}
          onClick={() => saveConsent('granted')}
        >
          Allow
        </button>
      </div>
    </div>
  );
}
