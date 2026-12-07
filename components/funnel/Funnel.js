'use client';

import Script from 'next/script';
import { useCallback, useEffect, useRef, useState } from 'react';
import { capture, identifyLead, startAnalytics, stopAnalytics } from '@/lib/funnel/analytics';
import { ATTRIBUTION_KEY, attributionForLead, captureAttribution } from '@/lib/funnel/attribution';
import { isUnder16 } from '@/lib/consent';
import { consentChoice, useAdsAllowed } from '@/lib/funnel/consent';
import { trackMeta } from '@/lib/funnel/meta';
import { readSession, removeSession, writeSession } from '@/lib/funnel/session';
import { PADDLE_SCRIPT_URL, initPaddle, isPaddleReady } from '@/lib/paddle';
import { EmailStep } from './EmailStep';
import { InterstitialStep } from './InterstitialStep';
import { MetaPixel } from './MetaPixel';
import { IntroStep } from './IntroStep';
import { PaywallStep } from './PaywallStep';
import { QuestionStep } from './QuestionStep';
import { SuccessStep } from './SuccessStep';
import styles from './Funnel.module.css';

// Тип шага → компонент и поведение шапки. header: шапка с «назад» и прогрессом;
// back: кнопка «назад» на шаге; skipOnBack: шаг не попадает в историю и
// пропускается при возврате (заставка «Analyzing…»).
const STEP_TYPES = {
  intro: { Component: IntroStep, header: false },
  question: { Component: QuestionStep },
  interstitial: { Component: InterstitialStep, back: false, skipOnBack: true },
  email: { Component: EmailStep },
  paywall: { Component: PaywallStep },
  success: { Component: SuccessStep, header: false },
};

const INITIAL = { index: 0, answers: {}, email: '', leadId: null, leadKey: null, purchasedEmail: null, viewSent: false };

/**
 * Воронка из массива шагов. Состояние (шаг, ответы, email, lead.id) лежит в
 * sessionStorage: переживает перезагрузку и уход на /terms/ и обратно. Каждый шаг —
 * запись в истории браузера, так что «назад» во встроенном браузере Instagram
 * листает шаги, а не закрывает воронку. ?reset в адресе начинает с нуля.
 *
 * consentRequired — страна посетителя в EEA/UK/CH (считает сервер): там пиксель и
 * события Meta только после согласия (#65).
 */
export function Funnel({ steps, storageKey, consentRequired = true }) {
  const [state, setState] = useState(INITIAL);
  const stateRef = useRef(INITIAL);
  const [restored, setRestored] = useState(false);
  const [paddleStatus, setPaddleStatus] = useState('loading');
  const [paddleWanted, setPaddleWanted] = useState(false);
  const [pixelLoaded, setPixelLoaded] = useState(null);
  const mainRef = useRef(null);

  const commit = useCallback((next) => {
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reset = params.has('reset');
    if (reset) {
      removeSession(storageKey);
      removeSession(ATTRIBUTION_KEY);
      params.delete('reset');
    }
    captureAttribution();
    const next = reconcile({ ...INITIAL, ...readSession(storageKey) }, steps);
    commit(next);
    writeHistory(next.index, 'replace', reset ? { depth: 0 } : {});
    if (reset) {
      // Адрес меняем, когда Next уже пропатчил history (его эффект идёт после
      // нашего), иначе роутер не узнает новый URL и вернёт ?reset при следующем
      // обновлении своего состояния.
      const query = params.toString();
      const url = `${window.location.pathname}${query ? `?${query}` : ''}`;
      setTimeout(() => writeHistory(0, 'replace', { depth: 0, url }), 0);
    }
    if (isPaddleReady()) setPaddleStatus('ready');
    setRestored(true);
  }, [steps, storageKey, commit]);

  useEffect(() => {
    if (restored) writeSession(storageKey, state);
  }, [state, restored, storageKey]);

  useEffect(() => {
    const onPopState = (event) => {
      const to = event.state?.funnelStep;
      if (typeof to !== 'number') return;
      const next = reconcile({ ...stateRef.current, index: to }, steps);
      commit(next);
      if (next.index !== to) writeHistory(next.index, 'replace');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [steps, commit]);

  const step = steps[state.index];
  const type = STEP_TYPES[step.type];
  const adsAllowed = useAdsAllowed(consentRequired, state.answers);

  // Согласие, данное или отозванное после шага email, догоняет лид на сервере:
  // по нему вебхук решает, слать ли триал и оплаты через недели.
  useEffect(() => {
    if (!restored || !state.leadId) return;
    fetch('/api/lead/consent/', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lead_id: state.leadId, consent: consentChoice(), ...attributionForLead() }),
    }).catch(() => {});
  }, [restored, adsAllowed, state.leadId]);

  // PostHog (#68) на том же разрешении, что и Meta: включается и гаснет вместе с ним.
  const analyticsOn = restored && adsAllowed;
  // Лид уже есть (перезагрузка, согласие заново после отзыва и reset) —
  // identify снова, иначе события чекаута уйдут на новый анонимный id.
  useEffect(() => {
    if (!analyticsOn) {
      stopAnalytics();
      return;
    }
    startAnalytics();
    if (state.leadId) identifyLead(state.leadId);
  }, [analyticsOn, state.leadId]);

  // Шаг воронки — событие на каждый показ; в дашборде воронка по step.
  useEffect(() => {
    if (analyticsOn) capture('funnel_step_viewed', { step: step.id, type: step.type, index: state.index });
  }, [analyticsOn, step.id, step.type, state.index]);

  // ViewContent — «открыл квиз», раз за сессию воронки. В EEA без согласия ждёт
  // его: согласился позже — событие уйдёт тогда.
  useEffect(() => {
    if (!restored || !adsAllowed || stateRef.current.viewSent) return;
    commit({ ...stateRef.current, viewSent: true });
    trackMeta('ViewContent');
  }, [restored, adsAllowed, commit]);

  // Paddle.js грузим с шага email: к пейволлу он уже готов, а до проявленного
  // намерения чужие скрипты на страницу не тянем.
  useEffect(() => {
    if (step.type === 'email' || step.type === 'paywall') setPaddleWanted(true);
  }, [step.type]);

  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [state.index]);

  const advance = useCallback(
    (patch = {}) => {
      const current = stateRef.current;
      // Ответ Under 16 — навсегда для этой воронки: флаг переживает «назад» и смену ответа.
      if (patch.answers && isUnder16(patch.answers)) patch = { ...patch, answers: { ...patch.answers, under16: true } };
      const to = Math.min(current.index + 1, steps.length - 1);
      const fromType = STEP_TYPES[steps[current.index].type];
      commit({ ...current, ...patch, index: to });
      writeHistory(to, fromType.skipOnBack ? 'replace' : 'push');
    },
    [steps, commit],
  );

  const back = useCallback(() => {
    const { index } = stateRef.current;
    const entry = window.history.state;
    if (entry?.funnelStep === index && entry.funnelDepth > 0) {
      window.history.back();
      return;
    }
    // Шаги до этого не в истории (вошли по ссылке с сохранённым состоянием) —
    // листаем на месте.
    const to = previousIndex(steps, index);
    commit({ ...stateRef.current, index: to });
    writeHistory(to, 'replace');
  }, [steps, commit]);

  const showHeader = type.header !== false;
  const showBack = type.back !== false && state.index > 0;
  const progress = Math.min(1, state.index / Math.max(1, steps.length - 2));
  const { Component } = type;

  return (
    <div className={styles.shell}>
      {paddleWanted && (
        <Script
          src={PADDLE_SCRIPT_URL}
          onReady={() => initPaddle() && setPaddleStatus('ready')}
          onError={() => setPaddleStatus('failed')}
        />
      )}

      <MetaPixel enabled={restored && adsAllowed} onStatus={setPixelLoaded} />

      {showHeader && (
        <header className={styles.header}>
          <button
            type="button"
            className={styles.back}
            onClick={back}
            aria-label="Back"
            style={{ visibility: showBack ? 'visible' : 'hidden' }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div
            className={styles.track}
            role="progressbar"
            aria-label="Progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <span className={styles.fill} style={{ width: `${progress * 100}%` }} />
          </div>
        </header>
      )}

      <main ref={mainRef} tabIndex={-1} className={styles.main}>
        <Component
          key={step.id}
          step={step}
          steps={steps}
          state={state}
          advance={advance}
          paddleStatus={paddleStatus}
          tracking={{ adsAllowed, pixelLoaded }}
        />
      </main>
    </div>
  );
}

// Состояние из sessionStorage или истории браузера может указывать туда, куда
// сейчас нельзя: на вопрос дальше неотвеченного, за email без лида, на пейволл
// после покупки (второй чекаут на тот же лид не нужен).
function reconcile(state, steps) {
  const at = (type) => steps.findIndex((s) => s.type === type);
  const success = at('success');
  const email = at('email');
  let index = Math.min(Math.max(0, Number(state.index) || 0), steps.length - 1);

  if (state.purchasedEmail && success >= 0) return { ...state, index: success };
  if (index === success) index = success - 1;

  const unanswered = steps.findIndex(
    (s, i) => i < index && s.type === 'question' && state.answers?.[s.id] === undefined,
  );
  if (unanswered >= 0) index = unanswered;
  if (!state.leadId && email >= 0 && index > email) index = email;

  return { ...state, index };
}

function previousIndex(steps, index) {
  let to = index - 1;
  while (to > 0 && STEP_TYPES[steps[to].type].skipOnBack) to -= 1;
  return Math.max(0, to);
}

// Next.js хранит в history.state свои поля (__NA и дерево роутера); запись без них
// он на «назад» перезагружает страницей. Пропатченный Next'ом pushState дописывает
// их сам, но первый эффект воронки идёт раньше патча — поэтому свои поля кладём
// поверх текущих. С url поля Next не копируем: пусть патч увидит смену адреса.
// funnelDepth — сколько шагов воронки лежит в истории перед этим: на нуле
// «назад» не должен уводить со страницы.
function writeHistory(index, mode, { depth: forcedDepth, url } = {}) {
  const current = window.history.state ?? {};
  const depth = forcedDepth ?? current.funnelDepth ?? 0;
  const data = {
    ...(url ? {} : current),
    funnelStep: index,
    funnelDepth: mode === 'push' ? depth + 1 : depth,
  };
  if (mode === 'push') window.history.pushState(data, '', url);
  else window.history.replaceState(data, '', url);
}
