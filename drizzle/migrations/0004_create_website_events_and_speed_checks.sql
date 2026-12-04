CREATE TABLE public.website_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('pageview','form_submit')),
  path text,
  referrer_host text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  channel text NOT NULL DEFAULT 'Direct',
  visitor_id text,
  session_id text,
  form_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.website_events TO authenticated;
GRANT ALL ON public.website_events TO service_role;
ALTER TABLE public.website_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.website_events
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read" ON public.website_events
  FOR SELECT TO authenticated
  USING (private.user_has_client_access(auth.uid(), client_id));
CREATE INDEX website_events_client_created_at_idx
  ON public.website_events (client_id, created_at DESC);

CREATE TABLE public.website_speed_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  url text NOT NULL,
  strategy text NOT NULL CHECK (strategy IN ('mobile','desktop')),
  performance_score integer,
  lcp_ms integer,
  fcp_ms integer,
  tbt_ms integer,
  cls numeric,
  error text,
  checked_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.website_speed_checks TO authenticated;
GRANT ALL ON public.website_speed_checks TO service_role;
ALTER TABLE public.website_speed_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.website_speed_checks
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read" ON public.website_speed_checks
  FOR SELECT TO authenticated
  USING (private.user_has_client_access(auth.uid(), client_id));
CREATE INDEX website_speed_checks_client_checked_at_idx
  ON public.website_speed_checks (client_id, checked_at DESC);

create or replace function public.growth_site_traffic(_client_id uuid, _days int default 30)
returns table(channel text, pageviews bigint, sessions bigint, visitors bigint, form_submits bigint)
language sql stable security invoker set search_path = public as $$
  select coalesce(e.channel,'Direct') as channel,
         count(*) filter (where e.event_type = 'pageview') as pageviews,
         count(distinct e.session_id) as sessions,
         count(distinct e.visitor_id) as visitors,
         count(*) filter (where e.event_type = 'form_submit') as form_submits
  from public.website_events e
  where e.client_id = _client_id and e.created_at >= now() - make_interval(days => greatest(_days,1))
  group by 1 order by 3 desc;
$$;
GRANT EXECUTE ON FUNCTION public.growth_site_traffic(uuid, integer) TO authenticated;

create or replace function public.growth_site_daily(_client_id uuid, _days int default 30)
returns table(day date, pageviews bigint, sessions bigint, form_submits bigint)
language sql stable security invoker set search_path = public as $$
  select (e.created_at at time zone 'America/Los_Angeles')::date as day,
         count(*) filter (where e.event_type = 'pageview'),
         count(distinct e.session_id),
         count(*) filter (where e.event_type = 'form_submit')
  from public.website_events e
  where e.client_id = _client_id and e.created_at >= now() - make_interval(days => greatest(_days,1))
  group by 1 order by 1;
$$;
GRANT EXECUTE ON FUNCTION public.growth_site_daily(uuid, integer) TO authenticated;