-- Run against a database with the migration applied:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/shared_data_test.sql
-- Raises an exception on the first failed check.
begin;
set local role anon;

-- 19 international students in London share groceries: not enough to show.
do $$ begin
  for i in 1..19 loop
    perform submit_month(gen_random_uuid(), '2026-12', 'London', 'international',
      jsonb_build_array(jsonb_build_object('category', 'Groceries', 'pounds', 150 + i * 5)));
  end loop;
  if exists (select 1 from city_averages('2026-12', 'London', 'international')) then
    raise exception 'FAIL: averages shown with fewer than 20 people';
  end if;
end $$;

-- The 20th makes it visible, with a rounded median and range.
do $$ declare r record; begin
  perform submit_month(gen_random_uuid(), '2026-12', 'London', 'international',
    '[{"category":"Groceries","pounds":300},{"category":"Transport","pounds":80}]');
  select * into r from city_averages('2026-12', 'London', 'international');
  if r.category <> 'Groceries' or r.people <> 20 or r.median_pounds % 5 <> 0 or r.low_pounds > r.median_pounds or r.high_pounds < r.median_pounds then
    raise exception 'FAIL: unexpected averages %', r;
  end if;
  if (select count(*) from city_averages('2026-12', 'London', 'international')) <> 1 then
    raise exception 'FAIL: Transport shown with only 1 person';
  end if;
  if (select count(*) from city_averages('2026-12', 'Manchester', null)) <> 0 then
    raise exception 'FAIL: other city leaked';
  end if;
end $$;

-- Sending again for the same month replaces, not adds.
do $$ declare k uuid := gen_random_uuid(); begin
  perform submit_month(k, '2026-11', 'Leeds', 'uk', '[{"category":"Groceries","pounds":100}]');
  perform submit_month(k, '2026-11', 'Leeds', 'uk', '[{"category":"Groceries","pounds":120}]');
end $$;

-- Amounts must be rounded to £5.
do $$ begin
  begin
    perform submit_month(gen_random_uuid(), '2026-12', 'London', 'uk', '[{"category":"Groceries","pounds":123}]');
    raise exception 'FAIL: unrounded amount accepted';
  exception when check_violation then null;
  end;
end $$;

-- Price tips need 3 different phones per chain, cheapest first.
do $$ declare r record; begin
  for i in 1..3 loop
    perform submit_prices(gen_random_uuid(), current_date, 'SE15',
      '[{"item_key":"volvic still water 6x1.5l","item_name":"Volvic still water 6 x 1.5L","price_pence":250,"chain":"Tesco"}]');
  end loop;
  for i in 1..2 loop
    perform submit_prices(gen_random_uuid(), current_date, 'SE15',
      '[{"item_key":"volvic still water 6x1.5l","item_name":"Volvic still water 6 x 1.5L","price_pence":200,"chain":"Lidl"}]');
  end loop;
  for i in 1..3 loop
    perform submit_prices(gen_random_uuid(), current_date, 'SE15',
      '[{"item_key":"volvic still water 6x1.5l","item_name":"Volvic still water 6 x 1.5L","price_pence":400,"chain":"Waitrose"}]');
  end loop;
  if (select string_agg(chain || ':' || usual_pence, ',') from price_tips('volvic still water 6x1.5l', 'SE15')) <> 'Tesco:250,Waitrose:400' then
    raise exception 'FAIL: price tips %', (select string_agg(chain || ':' || usual_pence, ',') from price_tips('volvic still water 6x1.5l', 'SE15'));
  end if;
end $$;

-- Search by typed words finds the same chains; fewer than 3 phones stay hidden.
do $$ begin
  if (select string_agg(chain || ':' || usual_pence, ',') from price_search('volvic water', 'SE15')) <> 'Tesco:250,Waitrose:400' then
    raise exception 'FAIL: price search %', (select string_agg(chain || ':' || usual_pence, ',') from price_search('volvic water', 'SE15'));
  end if;
  if exists (select 1 from price_search('volvic crisps', 'SE15')) or exists (select 1 from price_search('  ', null)) then
    raise exception 'FAIL: price search matched too much';
  end if;
end $$;

-- Website reminders: the app can save a push address but never read the list back; bad addresses refused.
do $$ begin
  perform save_push('https://push.example/abc', repeat('k', 40), repeat('a', 16));
  perform save_push('https://push.example/abc', repeat('j', 40), repeat('a', 16));
  perform save_push('https://push.example/def', repeat('k', 40), repeat('a', 16));
  perform delete_push('https://push.example/def');
  begin
    perform 1 from push_subscriptions limit 1;
    raise exception 'FAIL: push addresses readable by app';
  exception when insufficient_privilege then null;
  end;
  begin
    perform save_push('http://evil/x', repeat('k', 40), repeat('a', 16));
    raise exception 'FAIL: non-https push address accepted';
  exception when check_violation then null;
  end;
end $$;

-- The app can't read raw rows or call the photo counter.
do $$ begin
  begin
    perform 1 from monthly_totals limit 1;
    raise exception 'FAIL: raw totals readable';
  exception when insufficient_privilege then null;
  end;
  begin
    perform take_photo_read(10);
    raise exception 'FAIL: photo counter callable by app';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin
  if (select string_agg(endpoint || ':' || left(p256dh, 1), ',') from push_subscriptions) <> 'https://push.example/abc:j' then
    raise exception 'FAIL: push saves %', (select string_agg(endpoint, ',') from push_subscriptions);
  end if;
end $$;
-- The photo counter stops at the daily cap, and the server (service_role) can use it.
delete from photo_reads;
set role service_role;
do $$ begin
  if not take_photo_read(2) or not take_photo_read(2) or take_photo_read(2) then
    raise exception 'FAIL: daily cap';
  end if;
end $$;
reset role;

select 'ALL SHARED DATA CHECKS PASSED' as result;
rollback;
