'use client';

import { useEffect, useRef, useState } from 'react';
import { Mascot } from '@/components/Mascot';
import { capture } from '@/lib/funnel/analytics';
import styles from './Funnel.module.css';

// Как в приложении: ответ на миг подсвечивается, потом переход сам.
const ADVANCE_DELAY_MS = 260;

export function QuestionStep({ step, state, advance }) {
  const [picked, setPicked] = useState(state.answers[step.id]);
  const timer = useRef(null);
  const titleId = `${step.id}-title`;

  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = (key) => {
    if (timer.current) return;
    setPicked(key);
    // Как quiz_answered в приложении; возраст не отправляем вовсе (#20).
    if (step.id !== 'age') capture('quiz_answered', { question: step.id, answer: key });
    timer.current = setTimeout(
      () => advance({ answers: { ...state.answers, [step.id]: key } }),
      ADVANCE_DELAY_MS,
    );
  };

  return (
    <section className={styles.step}>
      <h1 id={titleId} className={`${styles.title} ${styles.enter}`} style={{ '--i': 0 }}>
        {step.title}
      </h1>
      {step.hint && (
        <p className={`${styles.hint} ${styles.enter}`} style={{ '--i': 1 }}>
          {step.hint}
        </p>
      )}
      <div role="radiogroup" aria-labelledby={titleId} className={styles.options}>
        {step.options.map((option, i) => (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={picked === option.key}
            className={`${styles.option} ${styles.enter}`}
            style={{ '--i': i + 2 }}
            onClick={() => pick(option.key)}
          >
            {option.mascot && (
              <span className={styles.optionFace} aria-hidden="true">
                <Mascot state={option.mascot} size={option.sub ? 44 : 32} />
              </span>
            )}
            <span className={styles.optionText}>
              <span className={styles.optionLabel}>{option.label}</span>
              {option.sub && <span className={styles.optionSub}>{option.sub}</span>}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
