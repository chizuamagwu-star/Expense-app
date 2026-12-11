-- One-time setup on the live project for the 10pm website reminder (not run in CI: needs Vault, pg_cron and pg_net).
-- No secret is typed by hand: the cron secret is made here, and the web push key pair is made by the
-- evening-reminder function on its first call and kept in the Vault. Only the public key is readable by the app.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'reminder_cron_secret')
where not exists (select 1 from vault.secrets where name = 'reminder_cron_secret');

-- Lets the evening-reminder function (service role only) read its keys from the Vault.
create or replace function public.reminder_keys()
returns table (vapid_public text, vapid_private text, cron_secret text)
language sql stable security definer set search_path = public, vault as $$
  select (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_vapid_public'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_vapid_private'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret');
$$;
revoke all on function public.reminder_keys() from public, anon, authenticated;
grant execute on function public.reminder_keys() to service_role;

-- The function stores its key pair once.
create or replace function public.save_reminder_vapid(p_public text, p_private text)
returns void language plpgsql security definer set search_path = public, vault as $$
begin
  if exists (select 1 from vault.secrets where name = 'reminder_vapid_private') then return; end if;
  perform vault.create_secret(p_public, 'reminder_vapid_public');
  perform vault.create_secret(p_private, 'reminder_vapid_private');
end $$;
revoke all on function public.save_reminder_vapid(text, text) from public, anon, authenticated;
grant execute on function public.save_reminder_vapid(text, text) to service_role;

-- The public key the app needs to subscribe. Not a secret.
create or replace function public.reminder_public_key()
returns text language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'reminder_vapid_public';
$$;
revoke all on function public.reminder_public_key() from public;
grant execute on function public.reminder_public_key() to anon;

-- 21:00 and 22:00 UTC; the function only sends when it is 10pm in London (GMT in winter, BST in summer).
select cron.schedule('evening-reminder', '0 8,9,21,22 * * *', $$
  select net.http_post(
    url := 'https://dmnkxyzglsgfulmgtuly.supabase.co/functions/v1/evening-reminder',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
$$);

-- Make the key pair now (the function does it on its first call), so the app can subscribe straight away.
select net.http_post(
  url := 'https://dmnkxyzglsgfulmgtuly.supabase.co/functions/v1/evening-reminder?setup=1',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret')),
  body := '{}'::jsonb);
