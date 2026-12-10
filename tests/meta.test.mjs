// События Meta (#67): роуты /api/e/, /api/lead/ и вебхук Paddle с подменённым fetch.
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { after, beforeEach, describe, test } from 'node:test';
import { flushAfter } from './stubs/next-server.mjs';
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
const { POST: postConsent } = await import('../app/api/lead/consent/route.js');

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

const request = (path, body, country, headers = {}) =>
  new Request(`https://www.rotshield.app${path}`, {
    method: 'POST',
    headers: {
      'user-agent': 'UA',
      'x-forwarded-for': '1.2.3.4, 10.0.0.1',
      ...(country ? { 'x-vercel-ip-country': country } : {}),
      ...headers,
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
    await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: EVENT_ID, consent: null }, 'CZ'));
    await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: EVENT_ID, consent: 'granted' }));
    assert.equal(sent.length, 1, 'без гео-заголовка согласие нужно, а оно true — уходит одно событие');
    await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: EVENT_ID }, 'GB'));
    assert.equal(sent.length, 1);
  });

  test('явный отказ сильнее страны: отказался в EU, зашёл из US — ничего', async () => {
    await postEvent(request('/api/e/', { event_name: 'ViewContent', event_id: EVENT_ID, consent: 'denied' }, 'US'));
    assert.equal(sent.length, 0);
  });

  test('Origin сверяется с Host: локальная сеть и Origin null проходят', async () => {
    const body = { event_name: 'ViewContent', event_id: EVENT_ID };
    const lan = { origin: 'http://192.168.1.5:3000', 'x-forwarded-host': '192.168.1.5:3000' };
    assert.equal((await postEvent(request('/api/e/', body, 'US', lan))).status, 200);
    assert.equal((await postEvent(request('/api/e/', body, 'US', { origin: 'null' }))).status, 200);
  });

  test('чужой Origin — 403; свой и без Origin — ок', async () => {
    const body = { event_name: 'ViewContent', event_id: EVENT_ID };
    assert.equal((await postEvent(request('/api/e/', body, 'US', { origin: 'https://evil.example' }))).status, 403);
    assert.equal((await postEvent(request('/api/e/', body, 'US', { origin: 'https://www.rotshield.app' }))).status, 200);
    assert.equal(sent.length, 1);
  });

  test('custom_data чекаута проходит, мусор — нет; url только свой', async () => {
    await postEvent(request('/api/e/', {
      event_name: 'InitiateCheckout', event_id: EVENT_ID, custom_data: { value: 6.99, currency: 'USD' },
      url: 'https://www.rotshield.app/dev/funnel/',
    }, 'US'));
    assert.deepEqual(lastEvent().custom_data, { value: 6.99, currency: 'USD' });
    assert.equal(lastEvent().event_source_url, 'https://www.rotshield.app/dev/funnel/');
    await postEvent(request('/api/e/', {
      event_name: 'InitiateCheckout', event_id: EVENT_ID, custom_data: { value: 'x', currency: 'usd', extra: 1 },
      url: 'https://evil.example/',
    }, 'US'));
    assert.equal(lastEvent().custom_data, undefined);
    assert.notEqual(lastEvent().event_source_url, 'https://evil.example/');
  });

  test('чекаут берёт email из лида, Under 16 — ничего', async () => {
    const leadId = crypto.randomUUID();
    db.leads.push({ id: leadId, email: 'a@b.co', answers: {} });
    await postEvent(request('/api/e/', { event_name: 'InitiateCheckout', event_id: EVENT_ID, lead_id: leadId }, 'US'));
    assert.deepEqual(lastEvent().user_data.em, [createHash('sha256').update('a@b.co').digest('hex')]);

    db.leads[0].answers = { age: 'lt16' };
    await postEvent(request('/api/e/', { event_name: 'InitiateCheckout', event_id: EVENT_ID, lead_id: leadId }, 'US'));
    // Липкий флаг: вернулся назад и выбрал другой возраст — всё равно ничего.
    db.leads[0].answers = { age: '20-24', under16: true };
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
    assert.equal(sent.length, 0, 'CAPI уходит после ответа');
    await flushAfter();
    const event = lastEvent();
    assert.equal(event.event_name, 'CompleteRegistration');
    assert.equal(event.event_id, EVENT_ID);
    assert.deepEqual(event.user_data.em, [createHash('sha256').update('a@b.co').digest('hex')]);
    assert.equal(event.user_data.fbc, 'fb.1.9.abc');
  });

  test('EEA без согласия: лид создаётся, но без IP/fbc и без события', async () => {
    const response = await postLead(request('/api/lead/', { email: 'a@b.co', fbc: 'fb.1.9.abc', event_id: EVENT_ID }, 'DE'));
    assert.equal(response.status, 200);
    await flushAfter();
    const lead = db.inserts.at(-1);
    assert.equal(lead.ads_allowed, false);
    assert.equal(lead.fbc, null);
    assert.equal(lead.client_ip, null);
    assert.equal(sent.length, 0);
  });

  test('Under 16: лид есть, события нет', async () => {
    await postLead(request('/api/lead/', { email: 'a@b.co', answers: { age: 'lt16' }, event_id: EVENT_ID }, 'US'));
    await postLead(request('/api/lead/', { email: 'a@b.co', answers: { age: '20-24', under16: true }, event_id: EVENT_ID }, 'US'));
    await flushAfter();
    assert.equal(db.inserts.at(-1).ads_allowed, false);
    assert.equal(sent.length, 0);
  });

  test('Meta висит — лид отвечает сразу, отправка обрывается за ~3 с', async () => {
    const keepAlive = setInterval(() => {}, 1000); // таймер AbortSignal.timeout не держит процесс
    globalThis.fetch = (url, init) =>
      new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
    const started = Date.now();
    const response = await postLead(request('/api/lead/', { email: 'a@b.co', event_id: EVENT_ID }, 'US'));
    assert.equal(response.status, 200);
    assert.ok(Date.now() - started < 500, 'ответ не ждёт Meta');
    await flushAfter();
    clearInterval(keepAlive);
    assert.ok(Date.now() - started < 4500);
  });

  test('чужой Origin — 403', async () => {
    const response = await postLead(request('/api/lead/', { email: 'a@b.co' }, 'US', { origin: 'https://evil.example' }));
    assert.equal(response.status, 403);
    assert.equal(db.inserts.length, 0);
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
  const hook = async (body) => {
    const response = await postWebhook(
      new Request('https://www.rotshield.app/api/paddle/webhook/', { method: 'POST', body: JSON.stringify(body) }),
    );
    await flushAfter();
    return response;
  };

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

  test('продление — Purchase с суммой без налога, system_generated, без event_source_url', async () => {
    db.leads.push(lead());
    await hook(transaction({ id: 'txn_2', origin: 'subscription_recurring', details: { totals: { total: '8469', tax: '1470' } } }));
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

describe('/api/lead/consent/', () => {
  const stored = (patch = {}) => {
    const row = { id: crypto.randomUUID(), answers: {}, ads_allowed: true, client_ip: '5.5.5.5', client_user_agent: 'UA', fbc: 'fbc', fbp: 'fbp', ...patch };
    db.leads.push(row);
    return row;
  };

  test('отзыв в EEA стирает IP, UA, fbc, fbp — вебхук больше ничего не шлёт', async () => {
    const row = stored();
    const response = await postConsent(request('/api/lead/consent/', { lead_id: row.id, consent: 'denied' }, 'FR'));
    assert.equal(response.status, 200);
    assert.deepEqual(
      { a: row.ads_allowed, ip: row.client_ip, ua: row.client_user_agent, fbc: row.fbc, fbp: row.fbp },
      { a: false, ip: null, ua: null, fbc: null, fbp: null },
    );
  });

  test('согласие после шага email включает лид и записывает IP/UA', async () => {
    const row = stored({ ads_allowed: false, client_ip: null, client_user_agent: null, fbc: null, fbp: null });
    await postConsent(request('/api/lead/consent/', { lead_id: row.id, consent: 'granted', fbp: 'fb.1.2.3' }, 'FR'));
    assert.equal(row.ads_allowed, true);
    assert.equal(row.client_ip, '1.2.3.4');
    assert.equal(row.fbp, 'fb.1.2.3');
  });

  test('Under 16 согласием не включить; вне EEA отзыв ничего не меняет', async () => {
    const minor = stored({ ads_allowed: false, answers: { under16: true } });
    await postConsent(request('/api/lead/consent/', { lead_id: minor.id, consent: 'granted' }, 'FR'));
    assert.equal(minor.ads_allowed, false);
    const us = stored();
    await postConsent(request('/api/lead/consent/', { lead_id: us.id, consent: null }, 'US'));
    assert.equal(us.ads_allowed, true);
  });

  test('без выбора в EEA — выключает; отказ из EU не включается сменой страны', async () => {
    const eu = stored();
    await postConsent(request('/api/lead/consent/', { lead_id: eu.id, consent: null }, 'FR'));
    assert.equal(eu.ads_allowed, false);
    const rejected = stored({ ads_allowed: false, client_ip: null });
    await postConsent(request('/api/lead/consent/', { lead_id: rejected.id, consent: 'denied' }, 'US'));
    await postConsent(request('/api/lead/consent/', { lead_id: rejected.id, consent: null }, 'US'));
    assert.equal(rejected.ads_allowed, false);
    assert.equal(rejected.client_ip, null);
  });

  test('мусор и чужой Origin', async () => {
    assert.equal((await postConsent(request('/api/lead/consent/', { lead_id: 'x' }, 'FR'))).status, 400);
    assert.equal((await postConsent(request('/api/lead/consent/', { lead_id: EVENT_ID }, 'FR', { origin: 'https://evil.example' }))).status, 403);
  });
});
