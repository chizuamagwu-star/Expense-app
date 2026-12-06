-- Website reminders ("Did you forget anything today?" at 10pm London).
-- Only the browser's push address is kept: no user id, no spending, nothing linking it to shared totals or prices.
create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 20 and 200),
  auth text not null check (length(auth) between 10 and 100),
  created_at date not null default current_date
);
alter table public.push_subscriptions enable row level security;
-- No policies: the app can only add or remove its own address through the functions below.

create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text)
returns void language sql security definer set search_path = public as $$
  insert into push_subscriptions (endpoint, p256dh, auth) values (p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
$$;

create or replace function public.delete_push(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint;
$$;

revoke all on function public.save_push(text, text, text) from public;
revoke all on function public.delete_push(text) from public;
grant execute on function public.save_push(text, text, text) to anon;
grant execute on function public.delete_push(text) to anon;
grant select, delete on public.push_subscriptions to service_role;
