'use client';

import { useEffect } from 'react';
import { Mascot } from '@/components/Mascot';
import { recapRows } from './recap';
import styles from './Funnel.module.css';

// Пауза перед email: человек видит свои же ответы, никаких выдуманных цифр.
export function InterstitialStep({ step, steps, state, advance }) {
  const duration = step.durationMs ?? 1800;
  const rows = recapRows(steps, state.answers);

  useEffect(() => {
    const timer = setTimeout(() => advance(), duration);
    return () => clearTimeout(timer);
  }, [advance, duration]);

  return (
    <section className={styles.analyzing}>
      <Mascot state="bright" size={112} breathing label="Rotshield mascot" />
      <h1 className={styles.title} role="status">
        {step.title}
      </h1>
      <div className={styles.meter} aria-hidden="true">
        <span style={{ animationDuration: `${duration}ms` }} />
      </div>
      <ul className={styles.ticks}>
        {rows.map((row, i) => (
          <li key={row.id} className={styles.tick} style={{ '--i': i }}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className={styles.tickLabel}>{row.label}</span>
            <span className={styles.tickValue}>{row.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
