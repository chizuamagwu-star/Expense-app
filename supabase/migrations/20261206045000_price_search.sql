-- Find shared prices by typed name ("oat milk", "crunch creams").
-- Every word must appear in the product name or key. Same 3-phone, 30-day rule as price_tips.
-- Returns up to 5 products, each with its chains cheapest first.
create or replace function public.price_search(p_text text, p_area text default null)
returns table (item_key text, item_name text, chain text, reports integer, usual_pence integer)
language sql stable security definer set search_path = public as $$
  with words as (
    select array_remove(regexp_split_to_array(lower(trim(left(coalesce(p_text, ''), 60))), '\s+'), '') as w
  ),
  rows as (
    select r.* from price_reports r, words
    where cardinality(words.w) > 0
      and r.week >= current_date - 30 and (p_area is null or r.area = p_area)
      and (select bool_and(lower(r.item_name) like '%' || x || '%' or r.item_key like '%' || x || '%') from unnest(words.w) x)
  ),
  per_chain as (
    select item_key, chain, count(distinct submission_key)::integer as reports,
           round(percentile_cont(0.5) within group (order by price_pence))::integer as usual_pence,
           mode() within group (order by item_name) as item_name
    from rows group by item_key, chain
    having count(distinct submission_key) >= 3
  ),
  top as (
    select item_key, sum(reports) as n from per_chain group by item_key order by n desc, item_key limit 5
  )
  select p.item_key, p.item_name, p.chain, p.reports, p.usual_pence
  from per_chain p join top t using (item_key)
  order by t.n desc, p.item_key, p.usual_pence
$$;
revoke all on function public.price_search(text, text) from public;
grant execute on function public.price_search(text, text) to anon;
