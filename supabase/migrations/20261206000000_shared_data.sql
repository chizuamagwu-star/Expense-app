-- Shared, anonymous data for the student spending app.
-- Nothing here identifies a person: no user id, name, shop visit time, card or exact location.
-- Each phone sends a random key that changes every month, so one month's rows can't be linked to another's.

create table public.monthly_totals (
  submission_key uuid not null,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  city text not null check (length(city) between 2 and 40),
  student_type text check (student_type in ('international', 'uk', 'notStudent')),
  category text not null check (length(category) between 2 and 40),
  pounds integer not null check (pounds > 0 and pounds % 5 = 0 and pounds <= 20000),
  primary key (submission_key, category)
);
create index monthly_totals_lookup on public.monthly_totals (month, city, student_type, category);

create table public.price_reports (
  submission_key uuid not null,
  week date not null,                         -- Monday of the week bought
  item_key text not null check (length(item_key) between 2 and 80),
  item_name text not null check (length(item_name) between 2 and 80),
  price_pence integer not null check (price_pence > 0 and price_pence <= 100000),
  chain text not null check (length(chain) between 2 and 40),
  area text not null check (area ~ '^[A-Z]{1,2}[0-9][0-9A-Z]?$' or area in ('London', 'Manchester', 'Birmingham', 'Leeds', 'Glasgow', 'Edinburgh', 'Bristol', 'Liverpool', 'Other')),
  primary key (submission_key, item_key, chain, week)
);
create index price_reports_lookup on public.price_reports (item_key, week);

-- Counts photo reads per day so a leaked app key can't run up the AI bill.
create table public.photo_reads (
  day date primary key default current_date,
  count integer not null default 0
);

alter table public.monthly_totals enable row level security;
alter table public.price_reports enable row level security;
alter table public.photo_reads enable row level security;
-- No policies: the app can't read or write these tables directly, only through the functions below.

-- Replace one phone's totals for one month (sent again as the month goes on).
create or replace function public.submit_month(p_key uuid, p_month text, p_city text, p_student_type text, p_totals jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p_totals) <> 'array' or jsonb_array_length(p_totals) > 20 then
    raise exception 'totals must be a list of up to 20 categories';
  end if;
  delete from monthly_totals where submission_key = p_key and month = p_month;
  insert into monthly_totals (submission_key, month, city, student_type, category, pounds)
  select p_key, p_month, p_city, p_student_type, t->>'category', (t->>'pounds')::integer
  from jsonb_array_elements(p_totals) t;
end $$;

-- Typical monthly spend per category. A category appears only when at least 20 different phones shared it.
create or replace function public.city_averages(p_month text, p_city text, p_student_type text default null)
returns table (category text, people integer, low_pounds integer, median_pounds integer, high_pounds integer)
language sql stable security definer set search_path = public as $$
  select category,
         count(*)::integer,
         (round(percentile_cont(0.25) within group (order by pounds) / 5) * 5)::integer,
         (round(percentile_cont(0.5)  within group (order by pounds) / 5) * 5)::integer,
         (round(percentile_cont(0.75) within group (order by pounds) / 5) * 5)::integer
  from monthly_totals
  where month = p_month and city = p_city and (p_student_type is null or student_type = p_student_type)
  group by category
  having count(*) >= 20
  order by 4 desc
$$;

-- Add item prices from one receipt or typed purchase.
create or replace function public.submit_prices(p_key uuid, p_week date, p_area text, p_items jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 60 then
    raise exception 'items must be a list of up to 60';
  end if;
  insert into price_reports (submission_key, week, item_key, item_name, price_pence, chain, area)
  select p_key, date_trunc('week', p_week)::date, i->>'item_key', i->>'item_name', (i->>'price_pence')::integer, i->>'chain', p_area
  from jsonb_array_elements(p_items) i
  on conflict (submission_key, item_key, chain, week) do update set price_pence = excluded.price_pence;
end $$;

-- Usual price of an item at each chain over the last 30 days, cheapest first.
-- A chain appears only when at least 3 different phones reported the item there.
create or replace function public.price_tips(p_item_key text, p_area text default null)
returns table (chain text, reports integer, usual_pence integer)
language sql stable security definer set search_path = public as $$
  select chain, count(distinct submission_key)::integer,
         round(percentile_cont(0.5) within group (order by price_pence))::integer
  from price_reports
  where item_key = p_item_key and week >= current_date - 30 and (p_area is null or area = p_area)
  group by chain
  having count(distinct submission_key) >= 3
  order by 3 asc
$$;

-- Used only by the read-photo function (service role). Returns false once today's cap is reached.
create or replace function public.take_photo_read(p_daily_cap integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into photo_reads (day, count) values (current_date, 1)
  on conflict (day) do update set count = photo_reads.count + 1
  returning count into n;
  return n <= p_daily_cap;
end $$;

revoke all on function public.take_photo_read(integer) from public, anon, authenticated;
grant execute on function public.submit_month(uuid, text, text, text, jsonb) to anon;
grant execute on function public.city_averages(text, text, text) to anon;
grant execute on function public.submit_prices(uuid, date, text, jsonb) to anon;
grant execute on function public.price_tips(text, text) to anon;
