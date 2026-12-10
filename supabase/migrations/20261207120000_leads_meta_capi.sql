-- Conversions API (#67): события из вебхука Paddle приходят, когда браузера уже нет,
-- поэтому IP и user agent первой страницы храним в лиде. pixel_loaded — загрузился ли
-- пиксель (доля заблокированных). ads_allowed — можно ли слать события по лиду:
-- вне EEA/UK/CH всегда, внутри — только с согласием (#65).
alter table public.leads
  add column client_ip text,
  add column client_user_agent text,
  add column pixel_loaded boolean,
  add column ads_allowed boolean not null default false;

-- Продления ищут лид по подписке.
create index leads_paddle_subscription_id_idx on public.leads (paddle_subscription_id);
