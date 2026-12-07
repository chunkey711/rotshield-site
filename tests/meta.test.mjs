// События Meta (#67): роуты /api/e/, /api/lead/ и вебхук Paddle с подменённым fetch.
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { after, beforeEach, describe, test } from 'node:test';
import { db, resetDb } from './stubs/supabaseAdmin.mjs';

Object.assign(process.env, {
  NEXT_PUBLIC_META_PIXEL_ID: '123',
  META_CAPI_TOKEN: 'token',
  META_TEST_EVENT_CODE: 'TEST1',
  PADDLE_WEBHOOK_SECRET: 'secret',
});

const { POST: postEvent } = await import('../app/api/e/route.js');
const { POST: postLead } = await import('../app/api/lead/route.js');
const { POST: postWebhook } = await import('../app/api/paddle/webhook/route.js');

const EVENT_ID = '22222222-2222-4222-8222-222222222222';
const realFetch = globalThis.fetch;
let sent;

beforeEach(() => {
  resetDb();
  sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response('{}', { status: 200 });
  };
});
after(() => {
  globalThis.fetch = realFetch;
});

const request = (path, body, country) =>
  new Request(`https://www.rotshield.app${path}`, {
    method: 'POST',
    headers: {
      'user-agent': 'UA',
      'x-forwarded-for': '1.2.3.4, 10.0.0.1',
      ...(country ? { 'x-vercel-ip-country': country } : {}),
    },
    body: JSON.stringify(body),
  });
const lastEvent = () => sent.at(-1).body.data[0];

describe('/api/e/', () => {
  test('принимает только ViewContent и InitiateCheckout с uuid', async () => {
    assert.equal((await postEvent(request('/api/e/', { event_name: 'Purchase', event_id: EVENT_ID }, 'US'))).status, 400);
    assert.equal((await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: 'x' }, 'US'))).status, 400);
    assert.equal(sent.length, 0);
  });

  test('вне EEA шлёт в Graph API с IP, UA и test_event_code', async () => {
    await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: EVENT_ID, fbp: 'fb.1.1.2' }, 'US'));
    assert.equal(sent.length, 1);
    assert.match(sent[0].url, /^https:\/\/graph\.facebook\.com\/v\d+\.0\/123\/events\?access_token=token$/);
    assert.equal(sent[0].body.test_event_code, 'TEST1');
    const event = lastEvent();
    assert.equal(event.event_name, 'ViewContent');
    assert.equal(event.event_id, EVENT_ID);
    assert.equal(event.action_source, 'website');
    assert.ok(event.event_source_url);
    assert.deepEqual(event.user_data, { fbp: 'fb.1.1.2', client_ip_address: '1.2.3.4', client_user_agent: 'UA' });
  });

  test('EEA без согласия и запрос без гео — ничего; с согласием — шлёт', async () => {
    await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: EVENT_ID, consent: false }, 'CZ'));
    await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: EVENT_ID, consent: true }));
    assert.equal(sent.length, 1, 'без гео-заголовка согласие нужно, а оно true — уходит одно событие');
    await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: EVENT_ID }, 'GB'));
    assert.equal(sent.length, 1);
  });

  test('чекаут берёт email из лида, Under 16 — ничего', async () => {
    const leadId = crypto.randomUUID();
    db.leads.push({ id: leadId, email: 'a@b.co', answers: {} });
    await postEvent(request('/api/e/', { event_name: 'InitiateCheckout', event_id: EVENT_ID, lead_id: leadId }, 'US'));
    assert.deepEqual(lastEvent().user_data.em, [createHash('sha256').update('a@b.co').digest('hex')]);

    db.leads[0].answers = { age: 'lt16' };
    await postEvent(request('/api/e/', { event_name: 'InitiateCheckout', event_id: EVENT_ID, lead_id: leadId }, 'US'));
    assert.equal(sent.length, 1);
  });
});

describe('/api/lead/', () => {
  test('CompleteRegistration с хэшем email и данные для вебхука в лиде', async () => {
    const response = await postLead(
      request('/api/lead/', { email: ' A@B.co ', fbc: 'fb.1.9.abc', event_id: EVENT_ID, pixel_loaded: false }, 'US'),
    );
    assert.equal(response.status, 200);
    assert.ok((await response.json()).id);
    const lead = db.inserts.at(-1);
    assert.equal(lead.ads_allowed, true);
    assert.equal(lead.client_ip, '1.2.3.4');
    assert.equal(lead.client_user_agent, 'UA');
    assert.equal(lead.pixel_loaded, false);
    const event = lastEvent();
    assert.equal(event.event_name, 'CompleteRegistration');
    assert.equal(event.event_id, EVENT_ID);
    assert.deepEqual(event.user_data.em, [createHash('sha256').update('a@b.co').digest('hex')]);
    assert.equal(event.user_data.fbc, 'fb.1.9.abc');
  });

  test('EEA без согласия: лид создаётся, но без IP/fbc и без события', async () => {
    const response = await postLead(request('/api/lead/', { email: 'a@b.co', fbc: 'fb.1.9.abc', event_id: EVENT_ID }, 'DE'));
    assert.equal(response.status, 200);
    const lead = db.inserts.at(-1);
    assert.equal(lead.ads_allowed, false);
    assert.equal(lead.fbc, null);
    assert.equal(lead.client_ip, null);
    assert.equal(sent.length, 0);
  });

  test('Under 16: лид есть, события нет', async () => {
    await postLead(request('/api/lead/', { email: 'a@b.co', answers: { age: 'lt16' }, event_id: EVENT_ID }, 'US'));
    assert.equal(db.inserts.at(-1).ads_allowed, false);
    assert.equal(sent.length, 0);
  });

  test('Meta висит — лид всё равно возвращается за ~3 с', async () => {
    const keepAlive = setInterval(() => {}, 1000); // таймер AbortSignal.timeout не держит процесс
    globalThis.fetch = (url, init) =>
      new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
    const started = Date.now();
    const response = await postLead(request('/api/lead/', { email: 'a@b.co', event_id: EVENT_ID }, 'US'));
    clearInterval(keepAlive);
    assert.equal(response.status, 200);
    assert.ok(Date.now() - started < 4500);
  });
});

describe('вебхук Paddle', () => {
  const now = () => new Date().toISOString();
  const lead = (patch = {}) => ({
    id: crypto.randomUUID(),
    email: 'a@b.co',
    answers: {},
    fbc: 'fbc',
    fbp: 'fbp',
    client_ip: '5.5.5.5',
    client_user_agent: 'UA2',
    ads_allowed: true,
    paddle_subscription_id: 'sub_1',
    welcome_sent_at: 'sent',
    ...patch,
  });
  const transaction = (patch) => ({
    event_type: 'transaction.completed',
    data: {
      id: 'txn_1',
      billed_at: now(),
      currency_code: 'USD',
      customer_id: 'ctm_1',
      subscription_id: 'sub_1',
      details: { totals: { total: '0' } },
      ...patch,
    },
  });
  const hook = (body) =>
    postWebhook(new Request('https://www.rotshield.app/api/paddle/webhook/', { method: 'POST', body: JSON.stringify(body) }));

  test('первая покупка на $0 — StartTrial, website, event_id = transaction.id', async () => {
    const l = lead();
    db.leads.push(l);
    const response = await hook(transaction({ origin: 'web', custom_data: { app: 'rotshield', rc_app_user_id: l.id } }));
    assert.equal(response.status, 200);
    const event = lastEvent();
    assert.equal(event.event_name, 'StartTrial');
    assert.equal(event.event_id, 'txn_1');
    assert.equal(event.action_source, 'website');
    assert.deepEqual(event.custom_data, { value: 0, currency: 'USD' });
    assert.equal(event.user_data.client_ip_address, '5.5.5.5');
  });

  test('продление — Purchase с суммой, system_generated, без event_source_url', async () => {
    db.leads.push(lead());
    await hook(transaction({ id: 'txn_2', origin: 'subscription_recurring', details: { totals: { total: '6999' } } }));
    const event = lastEvent();
    assert.equal(event.event_name, 'Purchase');
    assert.equal(event.action_source, 'system_generated');
    assert.equal(event.event_source_url, undefined);
    assert.deepEqual(event.custom_data, { value: 69.99, currency: 'USD' });
  });

  test('Scalemate, старые события, Under 16 и без согласия — ничего', async () => {
    db.leads.push(lead());
    await hook(transaction({ origin: 'subscription_recurring', subscription_id: 'sub_other', details: { totals: { total: '100' } } }));
    await hook(transaction({ origin: 'web', custom_data: { app: 'scalemate' } }));
    await hook(transaction({ origin: 'subscription_recurring', billed_at: '2026-01-01T00:00:00Z', details: { totals: { total: '100' } } }));
    db.leads[0].answers = { age: 'lt16' };
    await hook(transaction({ origin: 'subscription_recurring', details: { totals: { total: '100' } } }));
    db.leads[0].answers = {};
    db.leads[0].ads_allowed = false;
    await hook(transaction({ origin: 'subscription_recurring', details: { totals: { total: '100' } } }));
    assert.equal(sent.length, 0);
  });

  test('ошибка Meta не ломает вебхук', async () => {
    db.leads.push(lead());
    globalThis.fetch = async () => new Response('bad', { status: 400 });
    const response = await hook(transaction({ origin: 'subscription_recurring', details: { totals: { total: '100' } } }));
    assert.equal(response.status, 200);
  });
});

describe('подпись Paddle', async () => {
  // Настоящий модуль, не заглушка из hooks.mjs: импорт по относительному пути.
  const { isValidPaddleSignature } = await import('../lib/server/paddle.js');
  const sign = (body, ts) => `ts=${ts};h1=${createHmac('sha256', 'secret').update(`${ts}:${body}`).digest('hex')}`;
  const now = Date.now();
  const ts = Math.floor(now / 1000);

  test('верная подпись проходит, чужая и просроченная — нет', () => {
    assert.equal(isValidPaddleSignature('{}', sign('{}', ts), 'secret', now), true);
    assert.equal(isValidPaddleSignature('{"a":1}', sign('{}', ts), 'secret', now), false);
    assert.equal(isValidPaddleSignature('{}', sign('{}', ts - 600), 'secret', now), false);
    assert.equal(isValidPaddleSignature('{}', null, 'secret', now), false);
  });
});
