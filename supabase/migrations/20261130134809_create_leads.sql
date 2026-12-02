-- Лиды веб-воронки: шаг email в квизе. id лида = App User ID в RevenueCat (rc_app_user_id).
-- Читает и пишет только сервер секретным ключом: RLS включён без политик, гранты anon/authenticated сняты.
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 3 and 320),
  answers jsonb not null default '{}'::jsonb,
  fbc text,
  fbp text,
  utm jsonb,
  created_at timestamptz not null default now(),
  purchased_at timestamptz,
  paddle_customer_id text,
  paddle_subscription_id text,
  paddle_transaction_id text,
  user_id uuid references auth.users (id) on delete set null,
  welcome_sent_at timestamptz
);

create index leads_email_idx on public.leads (lower(email));
create index leads_user_id_idx on public.leads (user_id);

alter table public.leads enable row level security;
revoke all on table public.leads from anon, authenticated;

comment on table public.leads is 'Web funnel leads. id is the RevenueCat App User ID (rc_app_user_id). Server-only access.';
