'use client';

import { useState } from 'react';
import { capture, identifyLead } from '@/lib/funnel/analytics';
import { attributionForLead } from '@/lib/funnel/attribution';
import { consentChoice } from '@/lib/funnel/consent';
import { newEventId, pixelTrack } from '@/lib/funnel/meta';
import styles from './Funnel.module.css';

// Та же проверка, что в /api/lead/: явную опечатку ловим до запроса.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ERRORS = {
  invalid_email: "That email doesn't look right. Check it and try again.",
  server_error: "We couldn't save your email. Please try again in a moment.",
  network: "Couldn't reach the server. Check your connection and try again.",
};

export function EmailStep({ step, state, advance, tracking }) {
  const [email, setEmail] = useState(state.email);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const normalized = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalized)) {
      setError(ERRORS.invalid_email);
      return;
    }

    // Вернулся назад и ничего не поменял — лид тот же, второй не плодим.
    const leadKey = JSON.stringify([normalized, state.answers]);
    if (state.leadId && state.leadKey === leadKey) {
      advance({ email: normalized });
      return;
    }

    setBusy(true);
    setError(null);
    // CompleteRegistration: один event_id у пикселя и у CAPI, который шлёт /api/lead/.
    const eventId = newEventId();
    try {
      const response = await fetch('/api/lead/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalized,
          answers: state.answers,
          ...attributionForLead(),
          event_id: eventId,
          url: window.location.href.split('?')[0],
          consent: consentChoice(),
          pixel_loaded: tracking.pixelLoaded ?? undefined,
        }),
      });
      const lead = await response.json().catch(() => ({}));
      if (response.ok && lead.id) {
        if (tracking.adsAllowed) pixelTrack('CompleteRegistration', {}, eventId);
        identifyLead(lead.id);
        capture('lead_created');
        advance({ email: normalized, leadId: lead.id, leadKey });
        return;
      }
      capture('lead_failed', { code: ERRORS[lead.error] ? lead.error : 'server_error', status: response.status });
      setError(ERRORS[lead.error] ?? ERRORS.server_error);
    } catch {
      capture('lead_failed', { code: 'network' });
      setError(ERRORS.network);
    }
    setBusy(false);
  }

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
      <form className={`${styles.field} ${styles.enter}`} style={{ '--i': 2 }} onSubmit={submit} noValidate>
        <label htmlFor="funnel-email" className={styles.srOnly}>
          Email
        </label>
        <input
          id="funnel-email"
          className={styles.input}
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(null);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'funnel-email-error' : undefined}
        />
        {error && (
          <p id="funnel-email-error" className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={`pill pill--primary ${styles.cta}`} disabled={busy}>
          {busy ? 'Saving…' : step.cta}
        </button>
        <p className={styles.fine}>
          Used only for your Rotshield account — no marketing email.{' '}
          <a href="/privacy/" target="_blank" rel="noopener">
            Privacy Policy
          </a>
        </p>
      </form>
    </section>
  );
}
