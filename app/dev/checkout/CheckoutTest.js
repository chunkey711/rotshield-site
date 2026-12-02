'use client';

import { useState } from 'react';

// Test checkout page for Paddle sandbox
// 1. Enter email → creates lead via /api/lead/
// 2. Opens Paddle checkout with customData
// Requires: NEXT_PUBLIC_PADDLE_ENV, NEXT_PUBLIC_PADDLE_YEARLY_PRICE_ID
export default function CheckoutTest() {
  const [email, setEmail] = useState('');
  const [leadId, setLeadId] = useState(null);
  const [log, setLog] = useState([]);
  const [loading, setLoading] = useState(false);

  const record = (step, result) =>
    setLog((prev) => [{ step, at: new Date().toLocaleTimeString(), result }, ...prev]);

  async function createLead(e) {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch('/api/lead/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          answers: { test: true },
          utm: { source: 'dev_checkout' },
        }),
      });

      const data = await response.json();
      record('POST /api/lead/', { status: response.status, data });

      if (response.ok && data.id) {
        setLeadId(data.id);
      }
    } catch (err) {
      record('POST /api/lead/', { error: err.message });
    } finally {
      setLoading(false);
    }
  }

  function openCheckout() {
    if (!leadId) {
      alert('Create a lead first');
      return;
    }

    // Paddle sandbox or production
    const paddleEnv = process.env.NEXT_PUBLIC_PADDLE_ENV || 'sandbox';
    const priceId = process.env.NEXT_PUBLIC_PADDLE_YEARLY_PRICE_ID || '';

    if (!priceId) {
      alert('NEXT_PUBLIC_PADDLE_YEARLY_PRICE_ID is not set');
      return;
    }

    // Load Paddle.js if not already loaded
    if (!window.Paddle) {
      const script = document.createElement('script');
      script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
      script.onload = () => {
        initPaddle(paddleEnv, priceId);
      };
      document.head.appendChild(script);
    } else {
      initPaddle(paddleEnv, priceId);
    }
  }

  function initPaddle(env, priceId) {
    const clientToken = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN || '';

    if (env === 'sandbox') {
      window.Paddle.Environment.set('sandbox');
    }

    window.Paddle.Initialize({
      token: clientToken,
      checkout: {
        settings: {
          allowLogout: false,
        },
      },
    });

    window.Paddle.Checkout.open({
      items: [{ priceId, quantity: 1 }],
      customer: { email },
      customData: {
        app: 'rotshield',
        rc_app_user_id: leadId,
      },
    });

    record('Paddle.Checkout.open', { priceId, leadId, email });
  }

  return (
    <main style={{ maxWidth: 560, margin: '40px auto', padding: '0 16px', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 22 }}>Checkout test (sandbox)</h1>
      <p style={{ opacity: 0.7, fontSize: 14 }}>
        Step 1: Enter email → creates lead. Step 2: Open Paddle checkout.
      </p>

      <form onSubmit={createLead} style={row}>
        <input
          type="email"
          required
          placeholder="email (use real domain, not .test)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={input}
        />
        <button type="submit" disabled={loading}>
          {loading ? '...' : '1. Create Lead'}
        </button>
      </form>

      {leadId && (
        <div style={{ marginBottom: 16 }}>
          <strong>Lead ID:</strong> <code>{leadId}</code>
        </div>
      )}

      <button type="button" onClick={openCheckout} disabled={!leadId} style={{ marginBottom: 24 }}>
        2. Open Paddle Checkout
      </button>

      <h3>Test cards (Paddle sandbox)</h3>
      <ul style={{ fontSize: 14, opacity: 0.8 }}>
        <li>Success: 4242 4242 4242 4242</li>
        <li>Declined: 4000 0000 0000 0002</li>
        <li>3D Secure: 4000 0027 6000 3184</li>
      </ul>

      {log.map((entry, i) => (
        <pre key={i} style={{ background: 'rgba(127,127,127,0.12)', padding: 12, overflowX: 'auto', fontSize: 12 }}>
          {entry.at} {entry.step}
          {'\n'}
          {JSON.stringify(entry.result, null, 2)}
        </pre>
      ))}
    </main>
  );
}

const row = { display: 'flex', gap: 8, margin: '16px 0' };
const input = { flex: 1, padding: 8, fontSize: 16 };
