'use client';

import Script from 'next/script';
import { useState } from 'react';

// Тест цепочки на песочнице Paddle: email → /api/lead/ → чекаут → вебхук → аккаунт и письмо.
// Тот же вызов чекаута нужен воронке (#64). Удалить вместе с /dev/login после релиза 1.1.2.
// Клиентский токен песочницы публичный по задумке Paddle.
const SANDBOX_CLIENT_TOKEN = 'test_27cc03dcd65a6207bf2b6ec0ad8';
const PRICES = {
  yearlyTrial: { id: 'pri_01m7nq11hrn6tj463brqte4zvn', label: 'Yearly $69.99, 7-day trial' },
  weekly: { id: 'pri_01m7nq11pjk2b9r58xj6bv2649', label: 'Weekly $6.99' },
};

export default function CheckoutTest() {
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [plan, setPlan] = useState('yearlyTrial');
  const [log, setLog] = useState([]);

  const record = (step, result) =>
    setLog((prev) => [{ step, at: new Date().toLocaleTimeString(), result }, ...prev]);

  function initPaddle() {
    window.Paddle.Environment.set('sandbox');
    window.Paddle.Initialize({
      token: SANDBOX_CLIENT_TOKEN,
      eventCallback: (event) => event.name && record(event.name, event.data?.transaction_id ?? null),
    });
    setReady(true);
  }

  async function startCheckout(e) {
    e.preventDefault();
    const response = await fetch('/api/lead/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, answers: { source: 'dev-checkout' } }),
    });
    const lead = await response.json();
    record('POST /api/lead/', lead);
    if (!lead.id) return;

    window.Paddle.Checkout.open({
      items: [{ priceId: PRICES[plan].id, quantity: 1 }],
      customer: { email },
      customData: { app: 'rotshield', rc_app_user_id: lead.id },
      settings: { displayMode: 'overlay', allowLogout: false },
    });
  }

  return (
    <main style={{ maxWidth: 560, margin: '40px auto', padding: '0 16px', fontFamily: 'system-ui, sans-serif' }}>
      <Script src="https://cdn.paddle.com/paddle/v2/paddle.js" onLoad={initPaddle} />
      <h1 style={{ fontSize: 22 }}>Checkout test (Paddle sandbox)</h1>

      <form onSubmit={startCheckout}>
        <input type="email" required placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} style={input} />
        {Object.entries(PRICES).map(([key, price]) => (
          <label key={key} style={{ display: 'block', margin: '8px 0' }}>
            <input type="radio" name="plan" checked={plan === key} onChange={() => setPlan(key)} /> {price.label}
          </label>
        ))}
        <button type="submit" disabled={!ready}>{ready ? 'Checkout' : 'Loading Paddle…'}</button>
      </form>

      {log.map((entry, i) => (
        <pre key={i} style={{ background: 'rgba(127,127,127,0.12)', padding: 12, overflowX: 'auto', fontSize: 12 }}>
          {entry.at} {entry.step}{'\n'}{JSON.stringify(entry.result, null, 2)}
        </pre>
      ))}
    </main>
  );
}

const input = { width: '100%', padding: 8, fontSize: 16, boxSizing: 'border-box' };
