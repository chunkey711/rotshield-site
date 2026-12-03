import { useEffect, useRef } from 'react';

// Paddle.js в браузере, импортировать только из клиентских компонентов. Пока песочница: клиентский токен публичный по задумке Paddle.
// Перед боевым запуском — боевой токен, боевые price ID и PADDLE_ENV = 'production'.
const PADDLE_ENV = 'sandbox';
const PADDLE_CLIENT_TOKEN = 'test_27cc03dcd65a6207bf2b6ec0ad8';
export const PADDLE_SCRIPT_URL = 'https://cdn.paddle.com/paddle/v2/paddle.js';

// Оффер как в App Store. Цифры здесь же, где price ID, чтобы текст условий
// на пейволле не разъехался с тем, что реально спишет Paddle.
export const PLANS = {
  yearlyTrial: {
    priceId: 'pri_01m7nq11hrn6tj463brqte4zvn',
    name: 'Yearly',
    price: '$69.99',
    period: 'year',
    trialDays: 7,
    note: 'About $1.35 a week',
    cta: 'Start 7-day free trial',
  },
  weekly: {
    priceId: 'pri_01m7nq11pjk2b9r58xj6bv2649',
    name: 'Weekly',
    price: '$6.99',
    period: 'week',
    trialDays: 0,
    note: 'Billed every week',
    cta: 'Subscribe weekly',
  },
};

// События Paddle расходятся DOM-событием: Initialize зовётся раз за жизнь страницы,
// а подписчики (пейволл) монтируются и уходят. Переживает и HMR в dev.
const EVENT = 'rotshield:paddle';

export function initPaddle() {
  const Paddle = window.Paddle;
  if (!Paddle) return false;
  if (!Paddle.Initialized && !window.__rotshieldPaddle) {
    window.__rotshieldPaddle = true;
    Paddle.Environment.set(PADDLE_ENV);
    Paddle.Initialize({
      token: PADDLE_CLIENT_TOKEN,
      eventCallback: (event) => window.dispatchEvent(new CustomEvent(EVENT, { detail: event })),
    });
  }
  return true;
}

export function isPaddleReady() {
  return typeof window !== 'undefined' && Boolean(window.Paddle) && Boolean(window.__rotshieldPaddle || window.Paddle.Initialized);
}

// Email предзаполнен и заблокирован: купить на один адрес, а войти в приложении
// с другим нельзя. lead.id уходит в RevenueCat как App User ID.
export function openCheckout({ plan, email, leadId }) {
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  window.Paddle.Checkout.open({
    items: [{ priceId: PLANS[plan].priceId, quantity: 1 }],
    customer: { email },
    customData: { app: 'rotshield', rc_app_user_id: leadId },
    settings: { displayMode: 'overlay', allowLogout: false, theme: dark ? 'dark' : 'light' },
  });
}

export function closeCheckout() {
  window.Paddle?.Checkout?.close();
}

export function usePaddleEvents(handler) {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });
  useEffect(() => {
    const listener = (event) => handlerRef.current(event.detail);
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  }, []);
}
