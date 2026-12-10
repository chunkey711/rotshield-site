'use client';

import { useEffect, useRef, useState } from 'react';
import { capture } from '@/lib/funnel/analytics';
import { trackMeta } from '@/lib/funnel/meta';
import { PLANS, closeCheckout, openCheckout, usePaddleEvents } from '@/lib/paddle';
import { recapRows } from './recap';
import styles from './Funnel.module.css';

// Оверлей так и не открылся (ошибка внутри Paddle без события) — кнопку не держим.
const OPENING_TIMEOUT_MS = 10_000;

export function PaywallStep({ step, steps, state, advance, paddleStatus, tracking }) {
  const [planKey, setPlanKey] = useState(step.defaultPlan);
  const [checkout, setCheckout] = useState('idle'); // idle | opening | open
  const [error, setError] = useState(null);
  const openingTimer = useRef(null);
  // checkout.closed приходит и после нашего closeCheckout() на успехе — это не отказ.
  const completed = useRef(false);
  const plan = PLANS[planKey];
  const rows = recapRows(steps, state.answers, step.recap);

  useEffect(() => () => clearTimeout(openingTimer.current), []);

  usePaddleEvents((event) => {
    switch (event?.name) {
      case 'checkout.loaded':
        clearTimeout(openingTimer.current);
        setCheckout('open');
        break;
      case 'checkout.closed':
        clearTimeout(openingTimer.current);
        setCheckout('idle');
        if (!completed.current) capture('checkout_closed', { plan: planKey });
        break;
      case 'checkout.payment.failed':
        capture('checkout_failed', { plan: planKey, reason: 'payment' });
        break;
      case 'checkout.error':
        clearTimeout(openingTimer.current);
        setCheckout('idle');
        setError('Checkout ran into a problem. Please try again.');
        capture('checkout_failed', { plan: planKey, reason: 'error' });
        break;
      case 'checkout.completed':
        completed.current = true;
        capture('checkout_completed', { plan: planKey, trial: PLANS[planKey].trialDays > 0 });
        // Свой экран успеха вместо финала Paddle: там главное — что делать дальше.
        closeCheckout();
        advance({ purchasedEmail: event.data?.customer?.email ?? state.email });
        break;
    }
  });

  function startCheckout() {
    if (paddleStatus !== 'ready' || checkout !== 'idle') return;
    setError(null);
    setCheckout('opening');
    openingTimer.current = setTimeout(() => {
      setCheckout('idle');
      capture('checkout_failed', { plan: planKey, reason: 'timeout' });
    }, OPENING_TIMEOUT_MS);
    capture('checkout_opened', { plan: planKey, trial: plan.trialDays > 0 });
    if (tracking.adsAllowed) {
      trackMeta('InitiateCheckout', {
        params: { value: plan.trialDays > 0 ? 0 : Number(plan.price.slice(1)), currency: 'USD' },
        leadId: state.leadId,
      });
    }
    try {
      openCheckout({ plan: planKey, email: state.email, leadId: state.leadId });
    } catch {
      clearTimeout(openingTimer.current);
      setCheckout('idle');
      setError('Checkout ran into a problem. Please try again.');
      capture('checkout_failed', { plan: planKey, reason: 'open' });
    }
  }

  const buttonLabel =
    paddleStatus === 'loading' ? 'Loading checkout…' : checkout === 'opening' ? 'Opening checkout…' : plan.cta;

  return (
    <section className={styles.step}>
      <h1 className={`${styles.title} ${styles.enter}`} style={{ '--i': 0 }}>
        {step.title}
      </h1>
      {step.hint && (
        <p className={`${styles.hint} ${styles.enter}`} style={{ '--i': 1 }}>
          {step.hint}
        </p>
      )}

      {rows.length > 0 && (
        <dl className={`${styles.recap} ${styles.enter}`} style={{ '--i': 2 }}>
          {rows.map((row) => (
            <div key={row.id} className={styles.recapRow}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <fieldset className={`${styles.plans} ${styles.enter}`} style={{ '--i': 3 }}>
        <legend className={styles.srOnly}>Choose a plan</legend>
        {step.plans.map((key) => {
          const option = PLANS[key];
          return (
            <label key={key} className={styles.plan} data-selected={planKey === key}>
              <input
                type="radio"
                name="plan"
                value={key}
                checked={planKey === key}
                onChange={() => setPlanKey(key)}
                className={styles.srOnly}
              />
              <span className={styles.radio} aria-hidden="true" />
              <span className={styles.planText}>
                <span className={styles.planName}>
                  {option.name}
                  {option.trialDays > 0 && <span className={styles.badge}>{option.trialDays} days free</span>}
                </span>
                <span className={styles.planNote}>{option.note}</span>
              </span>
              <span className={styles.planPrice}>
                {option.price}
                <span>/{option.period}</span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className={`${styles.buy} ${styles.enter}`} style={{ '--i': 4 }}>
        <button
          type="button"
          className={`pill pill--primary ${styles.cta}`}
          onClick={startCheckout}
          disabled={paddleStatus !== 'ready' || checkout !== 'idle'}
        >
          {buttonLabel}
        </button>
        {paddleStatus === 'failed' && (
          <p className={styles.error} role="alert">
            Checkout couldn&apos;t load. Check your connection and reload the page.
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <p className={styles.terms}>{renewalTerms(plan)}</p>
      </div>

      {step.includes?.length > 0 && (
        <div className={`${styles.includes} ${styles.enter}`} style={{ '--i': 5 }}>
          <p className="overline">rotshield pro includes</p>
          <ul>
            {step.includes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      <p className={styles.merchant}>
        Payments are processed by Paddle.com, our reseller and Merchant of Record.{' '}
        <a href="/terms/" target="_blank" rel="noopener">Terms</a> ·{' '}
        <a href="/refund/" target="_blank" rel="noopener">Refunds</a> ·{' '}
        <a href="/privacy/" target="_blank" rel="noopener">Privacy</a>
      </p>
    </section>
  );
}

// Условия автопродления рядом с кнопкой: цена, период, триал, отмена.
function renewalTerms(plan) {
  const cancel = 'Cancel any time from your Paddle receipt email or at paddle.net.';
  if (plan.trialDays > 0) {
    return `Free for ${plan.trialDays} days, then ${plan.price} per ${plan.period}. Renews automatically every ${plan.period} until you cancel. Cancel before the trial ends and you won't be charged. ${cancel}`;
  }
  return `${plan.price} today, then ${plan.price} every ${plan.period}. Renews automatically until you cancel. ${cancel}`;
}
