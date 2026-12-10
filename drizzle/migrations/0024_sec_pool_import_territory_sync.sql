-- SEC roster -> lead pool support.
-- 1) ZIP centroids (US Census gazetteer), filled by sec-adv-import for ZIPs that appear in the pool.
create table if not exists public.nl_zip_geo (
  zip text primary key,
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);
revoke all on public.nl_zip_geo from anon, authenticated;
grant all on public.nl_zip_geo to service_role;
alter table public.nl_zip_geo enable row level security;

-- ZIPs used by pool firms in the given states that have no centroid yet.
create or replace function public.nl_pool_zips_missing_geo(_states text[])
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct left(p.zip, 5)), '{}')
  from nl_lead_pool_firms p
  where upper(p.state) = any (select upper(x) from unnest(_states) x)
    and p.zip ~ '^\d{5}'
    and not exists (select 1 from nl_zip_geo g where g.zip = left(p.zip, 5))
$$;
revoke all on function public.nl_pool_zips_missing_geo(text[]) from public, anon, authenticated;
grant execute on function public.nl_pool_zips_missing_geo(text[]) to service_role;

-- City centre = average ZIP centroid of the pool firms in that city.
create or replace function public.nl_pool_city_geo(_state text)
returns table (city_key text, city text, lat double precision, lng double precision, available int)
language sql stable security definer set search_path = public as $$
  select upper(p.city), max(p.city), avg(g.lat), avg(g.lng),
         (count(*) filter (where p.status = 'available' and p.owner_rep_id is null))::int
  from nl_lead_pool_firms p
  left join nl_zip_geo g on g.zip = left(p.zip, 5)
  where upper(p.state) = upper(_state) and coalesce(trim(p.city), '') <> ''
  group by upper(p.city)
$$;
revoke all on function public.nl_pool_city_geo(text) from public, anon, authenticated;
grant execute on function public.nl_pool_city_geo(text) to service_role;

-- 2) After a pool load: put cities back into the existing city-by-city queue.
--    a) A 'done' city that has available, unclaimed pool firms again -> queued (keeps its place in the order).
--    b) A city with available firms that is in nobody's queue -> appended to the queue of the salesman who works that
--       state (if several do: the one whose city is closest), walking outward closest-city-first from the end of the queue.
create or replace function public.nl_territory_sync_pool(_states text[] default array['CA'])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  reopened int := 0; added int := 0; rc int;
  st text; rep uuid; cur_lat double precision; cur_lng double precision; nxt record;
begin
  with u as (
    update nl_lead_territories t
       set status = 'queued', source_exhausted = false, done_at = null
     where t.active and t.city is not null and t.status = 'done'
       and upper(t.state) = any (select upper(x) from unnest(_states) x)
       and exists (select 1 from nl_lead_pool_firms p
                    where p.status = 'available' and p.owner_rep_id is null
                      and upper(p.state) = upper(t.state) and upper(p.city) = upper(t.city))
    returning 1)
  select count(*) into reopened from u;

  drop table if exists pg_temp._nl_terr_cand;
  create temp table _nl_terr_cand (state text, city text, lat double precision, lng double precision, rep uuid) on commit drop;

  foreach st in array _states loop
    st := upper(st);
    insert into _nl_terr_cand (state, city, lat, lng, rep)
    select st, c.city, c.lat, c.lng,
      coalesce(
        -- salesman whose existing city is closest
        (select t.rep_user_id
           from nl_lead_territories t
           join nl_pool_city_geo(st) tg on tg.city_key = upper(t.city)
          where t.active and t.city is not null and upper(t.state) = st
            and c.lat is not null and tg.lat is not null
          order by power(tg.lat - c.lat, 2) + power((tg.lng - c.lng) * cos(radians(c.lat)), 2)
          limit 1),
        -- no coordinates: the salesman with the most cities in this state
        (select t.rep_user_id from nl_lead_territories t
          where t.active and upper(t.state) = st
          group by t.rep_user_id order by count(*) desc, t.rep_user_id limit 1))
    from nl_pool_city_geo(st) c
    where c.available > 0
      and not exists (select 1 from nl_lead_territories t where upper(t.state) = st and upper(t.city) = c.city_key);

    for rep in select distinct c.rep from _nl_terr_cand c where c.state = st and c.rep is not null loop
      -- continue the walk from the last city in this salesman's queue that has coordinates
      cur_lat := null; cur_lng := null;
      select tg.lat, tg.lng into cur_lat, cur_lng
        from nl_lead_territories t
        join nl_pool_city_geo(st) tg on tg.city_key = upper(t.city)
       where t.rep_user_id = rep and t.active and t.city is not null and upper(t.state) = st and tg.lat is not null
       order by t.position desc nulls last limit 1;
      loop
        select c.* into nxt from _nl_terr_cand c
         where c.state = st and c.rep = rep
         order by (c.lat is null),
                  case when c.lat is null or cur_lat is null then 0
                       else power(c.lat - cur_lat, 2) + power((c.lng - cur_lng) * cos(radians(cur_lat)), 2) end,
                  c.city
         limit 1;
        exit when not found;
        delete from _nl_terr_cand c where c.state = st and c.city = nxt.city;
        insert into nl_lead_territories (rep_user_id, state, city, active, status, source_exhausted)
        values (rep, st, nxt.city, true, 'queued', false)
        on conflict do nothing;
        get diagnostics rc = row_count;
        added := added + rc;
        if nxt.lat is not null then cur_lat := nxt.lat; cur_lng := nxt.lng; end if;
      end loop;
    end loop;
  end loop;

  return jsonb_build_object('reopened', reopened, 'added', added);
end $$;
revoke all on function public.nl_territory_sync_pool(text[]) from public, anon, authenticated;
grant execute on function public.nl_territory_sync_pool(text[]) to service_role;