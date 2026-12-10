create or replace function public.nl_territory_sync_pool(_states text[] default array['CA'])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_reopened int := 0; v_added int := 0; v_rc int;
  v_st text; v_rep uuid; v_lat double precision; v_lng double precision; v_next record;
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
  select count(*) into v_reopened from u;

  drop table if exists pg_temp._nl_terr_cand;
  create temp table _nl_terr_cand (state text, city text, lat double precision, lng double precision, rep uuid) on commit drop;

  foreach v_st in array _states loop
    v_st := upper(v_st);
    insert into _nl_terr_cand (state, city, lat, lng, rep)
    select v_st, c.city, c.lat, c.lng,
      coalesce(
        -- salesman whose existing city is closest
        (select t.rep_user_id
           from nl_lead_territories t
           join nl_pool_city_geo(v_st) tg on tg.city_key = upper(t.city)
          where t.active and t.city is not null and upper(t.state) = v_st
            and c.lat is not null and tg.lat is not null
          order by power(tg.lat - c.lat, 2) + power((tg.lng - c.lng) * cos(radians(c.lat)), 2)
          limit 1),
        -- no coordinates: the salesman with the most cities in this state
        (select t.rep_user_id from nl_lead_territories t
          where t.active and upper(t.state) = v_st
          group by t.rep_user_id order by count(*) desc, t.rep_user_id limit 1))
    from nl_pool_city_geo(v_st) c
    where c.available > 0
      and not exists (select 1 from nl_lead_territories t where upper(t.state) = v_st and upper(t.city) = c.city_key);

    for v_rep in select distinct c.rep from _nl_terr_cand c where c.state = v_st and c.rep is not null loop
      -- continue the walk from the last city in this salesman's queue that has coordinates
      v_lat := null; v_lng := null;
      select tg.lat, tg.lng into v_lat, v_lng
        from nl_lead_territories t
        join nl_pool_city_geo(v_st) tg on tg.city_key = upper(t.city)
       where t.rep_user_id = v_rep and t.active and t.city is not null and upper(t.state) = v_st and tg.lat is not null
       order by t.position desc nulls last limit 1;
      loop
        select c.* into v_next from _nl_terr_cand c
         where c.state = v_st and c.rep = v_rep
         order by (c.lat is null),
                  case when c.lat is null or v_lat is null then 0
                       else power(c.lat - v_lat, 2) + power((c.lng - v_lng) * cos(radians(v_lat)), 2) end,
                  c.city
         limit 1;
        exit when not found;
        delete from _nl_terr_cand c where c.state = v_st and c.city = v_next.city;
        insert into nl_lead_territories (rep_user_id, state, city, active, status, source_exhausted)
        values (v_rep, v_st, v_next.city, true, 'queued', false)
        on conflict do nothing;
        get diagnostics v_rc = row_count;
        v_added := v_added + v_rc;
        if v_next.lat is not null then v_lat := v_next.lat; v_lng := v_next.lng; end if;
      end loop;
    end loop;
  end loop;

  return jsonb_build_object('reopened', v_reopened, 'added', v_added);
end $$;
revoke all on function public.nl_territory_sync_pool(text[]) from public, anon, authenticated;
grant execute on function public.nl_territory_sync_pool(text[]) to service_role;