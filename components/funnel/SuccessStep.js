import { Mascot } from '@/components/Mascot';
import { APP_STORE_URL } from '@/lib/links';
import styles from './Funnel.module.css';

// Письмо с теми же шагами шлёт вебхук Paddle (/api/paddle/webhook).
export function SuccessStep({ step, state }) {
  const email = state.purchasedEmail ?? state.email;
  return (
    <section className={styles.success}>
      <div className={styles.successHead}>
        <span className={styles.glow} aria-hidden="true" />
        <div className={styles.enter} style={{ '--i': 0 }}>
          <Mascot state="thriving" size={112} breathing label="Rotshield mascot" />
        </div>
        <p className={`overline ${styles.enter}`} style={{ '--i': 1 }}>
          rotshield pro
        </p>
        <h1 className={`${styles.introTitle} ${styles.enter}`} style={{ '--i': 2 }}>
          {step.title}
        </h1>
      </div>

      <div className={`${styles.boughtWith} ${styles.enter}`} style={{ '--i': 3 }}>
        <span className="overline">bought with</span>
        <strong>{email}</strong>
      </div>

      <ol className={styles.howto}>
        <li className={styles.enter} style={{ '--i': 4 }}>
          <span className={styles.num}>1</span>
          <div>
            <h2>Download Rotshield</h2>
            <a className={styles.badgeLink} href={APP_STORE_URL}>
              <picture>
                <source srcSet="/badges/app-store-white.svg" media="(prefers-color-scheme: dark)" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/badges/app-store-black.svg" alt="Download on the App Store" width={162} height={54} />
              </picture>
            </a>
          </div>
        </li>
        <li className={styles.enter} style={{ '--i': 5 }}>
          <span className={styles.num}>2</span>
          <div>
            <h2>{step.activation}</h2>
            <p>We&apos;ll email you a 6-digit code to confirm it&apos;s you.</p>
          </div>
        </li>
      </ol>

      <p className={`caption ${styles.enter}`} style={{ '--i': 6 }}>
        These steps are also on their way to your inbox.
      </p>
    </section>
  );
}
