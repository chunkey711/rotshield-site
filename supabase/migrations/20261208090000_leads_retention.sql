-- Срок хранения лидов без покупки (#65, политика «How long it is kept»): 90 дней с шага email.
-- Чистит pg_cron в самой базе, раз в сутки. Лиды с покупкой (purchased_at) живут, пока жив аккаунт.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'leads-delete-unpurchased-90d',
  '17 3 * * *',
  $$delete from public.leads where purchased_at is null and created_at < now() - interval '90 days'$$
);
