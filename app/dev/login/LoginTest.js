'use client';

import { useState } from 'react';
import { supabase, SUPABASE_URL } from '@/lib/supabase';

// Тестовая страница входа по коду: проверяет ключи и показывает сырые ответы Supabase,
// чтобы Майк повторил ту же логику в приложении. Удалить, когда вход заработает в 1.1.2.
export default function LoginTest() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [log, setLog] = useState([]);

  const record = (step, result) =>
    setLog((prev) => [{ step, at: new Date().toLocaleTimeString(), result }, ...prev]);

  async function sendCode(e) {
    e.preventDefault();
    const { data, error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    record('signInWithOtp', { data, error: error && { name: error.name, status: error.status, code: error.code, message: error.message } });
  }

  async function verify(e) {
    e.preventDefault();
    const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    record('verifyOtp', {
      user: data?.user && { id: data.user.id, email: data.user.email, user_metadata: data.user.user_metadata },
      error: error && { name: error.name, status: error.status, code: error.code, message: error.message },
    });
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    record('signOut', { error: error?.message ?? null });
  }

  return (
    <main style={{ maxWidth: 560, margin: '40px auto', padding: '0 16px', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 22 }}>Login test</h1>
      <p style={{ opacity: 0.7, fontSize: 14 }}>Project: {SUPABASE_URL}</p>

      <form onSubmit={sendCode} style={row}>
        <input type="email" required placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} style={input} />
        <button type="submit">Send code</button>
      </form>

      <form onSubmit={verify} style={row}>
        <input inputMode="numeric" required placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.trim())} style={input} />
        <button type="submit">Verify</button>
      </form>

      <button type="button" onClick={signOut}>Sign out</button>

      {log.map((entry, i) => (
        <pre key={i} style={{ background: 'rgba(127,127,127,0.12)', padding: 12, overflowX: 'auto', fontSize: 12 }}>
          {entry.at} {entry.step}{'\n'}{JSON.stringify(entry.result, null, 2)}
        </pre>
      ))}
    </main>
  );
}

const row = { display: 'flex', gap: 8, margin: '16px 0' };
const input = { flex: 1, padding: 8, fontSize: 16 };
