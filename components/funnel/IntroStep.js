import { Mascot } from '@/components/Mascot';
import styles from './Funnel.module.css';

export function IntroStep({ step, advance }) {
  return (
    <section className={styles.intro}>
      <div className={styles.introBody}>
        <span className={styles.glow} aria-hidden="true" />
        <div className={styles.enter} style={{ '--i': 0 }}>
          <Mascot state="thriving" size={132} breathing label="Rotshield mascot" />
        </div>
        <p className={`overline ${styles.enter}`} style={{ '--i': 1 }}>
          {step.overline}
        </p>
        <h1 className={`${styles.introTitle} ${styles.enter}`} style={{ '--i': 2 }}>
          {step.title} {step.emphasis && <em>{step.emphasis}</em>}
        </h1>
        <p className={`${styles.lede} ${styles.enter}`} style={{ '--i': 3 }}>
          {step.body}
        </p>
      </div>
      <div className={`${styles.dock} ${styles.enter}`} style={{ '--i': 4 }}>
        <button type="button" className={`pill pill--primary ${styles.cta}`} onClick={() => advance()}>
          {step.cta}
        </button>
        {step.caption && <p className="caption">{step.caption}</p>}
      </div>
    </section>
  );
}
