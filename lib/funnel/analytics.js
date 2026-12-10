// PostHog на сайте (#68): тот же проект, что у приложения (EU, ключ из app.json —
// публичный по задумке PostHog). Только воронка и только с разрешения: в EEA/UK/CH —
// после согласия, после Under 16 — никогда. IP проект не хранит (#3).
// SDK грузится лениво: без разрешения он не нужен, а первый экран из Instagram должен быть лёгким.
const PROJECT_KEY = 'phc_ukyxpQZB6afFtWuZ7TcaRTNQojpr56z8bEFDVWHyHdq9';

let client = null;
let sdk = null;
let enabled = false;
const queue = [];

export function startAnalytics() {
  enabled = true;
  sdk ??= import('posthog-js');
  sdk.then(({ default: posthog }) => {
    // Разрешение могли отозвать, пока SDK грузился (Under 16, отказ) — тогда не
    // инициализируем вовсе: init уже ставит куку и ходит за конфигом.
    if (!enabled) return;
    if (!client) {
      posthog.init(PROJECT_KEY, {
        api_host: 'https://eu.i.posthog.com',
        ui_host: 'https://eu.posthog.com',
        // Профиль появляется на identify(lead.id); как в приложении — identified_only.
        person_profiles: 'identified_only',
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        disable_session_recording: true,
      });
      client = posthog;
    }
    client.set_config({ disable_persistence: false });
    // Отказ PostHog помнит в своём хранилище — снимаем при новом разрешении.
    if (client.has_opted_out_capturing()) client.opt_in_capturing();
    while (queue.length) queue.shift()(client);
  });
}

// Under 16 или отзыв согласия: больше ничего не шлём, забываем идентификатор и
// стираем куку/localStorage PostHog — disable_persistence удаляет хранилище.
export function stopAnalytics() {
  enabled = false;
  queue.length = 0;
  if (!client) return;
  client.opt_out_capturing();
  client.reset();
  client.set_config({ disable_persistence: true });
}

function run(fn) {
  if (!enabled) return;
  if (client && !client.has_opted_out_capturing()) fn(client);
  else queue.push(fn);
}

export function capture(event, properties = {}) {
  run((posthog) => posthog.capture(event, { ...properties, surface: 'web' }));
}

// lead.id = rc_app_user_id: приложение после входа по коду зовёт identify с ним же,
// и веб с приложением склеиваются в одного человека.
export function identifyLead(leadId) {
  run((posthog) => posthog.identify(leadId));
}
