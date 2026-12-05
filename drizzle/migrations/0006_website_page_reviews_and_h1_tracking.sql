ALTER TABLE public.website_events
  ADD COLUMN IF NOT EXISTS h1_text text,
  ADD COLUMN IF NOT EXISTS h1_bold boolean,
  ADD COLUMN IF NOT EXISTS h1_count integer;

CREATE TABLE public.website_page_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  path text NOT NULL,
  reviewed_by_name text NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  is_private boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.website_page_reviews TO authenticated;
GRANT ALL ON public.website_page_reviews TO service_role;
ALTER TABLE public.website_page_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all" ON public.website_page_reviews
  FOR ALL TO authenticated
  USING (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()))
  WITH CHECK (private.is_admin_or_operator(auth.uid()) OR private.is_internal_staff(auth.uid()));
CREATE POLICY "client_read_public" ON public.website_page_reviews
  FOR SELECT TO authenticated
  USING (private.user_has_client_access(auth.uid(), client_id) AND is_private = false);
CREATE INDEX website_page_reviews_client_path_reviewed_at_idx
  ON public.website_page_reviews (client_id, path, reviewed_at DESC);

create or replace function public.growth_site_pages(_client_id uuid, _days int default 30)
returns table(path text, pageviews bigint, sessions bigint, form_submits bigint, last_seen timestamptz, h1_text text, h1_bold boolean, h1_count integer, h1_checked_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with ev as (
    select * from public.website_events e
    where e.client_id = _client_id and e.created_at >= now() - make_interval(days => greatest(_days,1))
  ), agg as (
    select coalesce(path,'/') as path,
           count(*) filter (where event_type = 'pageview') as pageviews,
           count(distinct session_id) as sessions,
           count(*) filter (where event_type = 'form_submit') as form_submits,
           max(created_at) as last_seen
    from ev group by 1
  ), h1 as (
    select distinct on (coalesce(path,'/')) coalesce(path,'/') as path, h1_text, h1_bold, h1_count, created_at as h1_checked_at
    from ev where event_type = 'pageview' and h1_count is not null
    order by coalesce(path,'/'), created_at desc
  )
  select a.path, a.pageviews, a.sessions, a.form_submits, a.last_seen, h.h1_text, h.h1_bold, h.h1_count, h.h1_checked_at
  from agg a left join h1 h on h.path = a.path
  order by a.pageviews desc;
$$;
REVOKE EXECUTE ON FUNCTION public.growth_site_pages(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.growth_site_pages(uuid, integer) TO authenticated;