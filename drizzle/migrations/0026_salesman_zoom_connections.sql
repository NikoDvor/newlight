CREATE TABLE public.nl_zoom_connections (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  zoom_user_id text NOT NULL,
  zoom_email text,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  scopes text,
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nl_zoom_connections_zoom_user_id_idx ON public.nl_zoom_connections (zoom_user_id);

REVOKE ALL ON public.nl_zoom_connections FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nl_zoom_connections TO service_role;
ALTER TABLE public.nl_zoom_connections ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: the Zoom tokens are readable by the service role only.
COMMENT ON TABLE public.nl_zoom_connections IS 'Per-salesman Zoom OAuth connection. Tokens: service role only. Clients read my_zoom_connection() / admin_zoom_connections().';

CREATE OR REPLACE FUNCTION public.my_zoom_connection()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  select jsonb_build_object(
    'connected', c.user_id is not null,
    'zoom_email', c.zoom_email,
    'connected_at', c.connected_at)
  from (select auth.uid() as uid) me
  left join public.nl_zoom_connections c on c.user_id = me.uid;
$fn$;

CREATE OR REPLACE FUNCTION public.admin_zoom_connections()
RETURNS TABLE (user_id uuid, zoom_email text, connected_at timestamptz)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only'; end if;
  return query select c.user_id, c.zoom_email, c.connected_at from public.nl_zoom_connections c;
end $fn$;

CREATE OR REPLACE FUNCTION public.nl_zoom_setup_skip()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.nl_rep_onboarding_items(user_id, item_key, done, done_at, done_by)
  values (auth.uid(), 'zoom', true, now(), auth.uid())
  on conflict (user_id, item_key) do nothing;
end $fn$;

CREATE OR REPLACE FUNCTION public.nl_zoom_setup_skipped()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  select exists (select 1 from public.nl_rep_onboarding_items o
                 where o.user_id = auth.uid() and o.item_key = 'zoom' and o.done);
$fn$;

REVOKE EXECUTE ON FUNCTION public.my_zoom_connection() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_zoom_connections() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.nl_zoom_setup_skip() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.nl_zoom_setup_skipped() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_zoom_connection() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_zoom_connections() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.nl_zoom_setup_skip() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.nl_zoom_setup_skipped() TO authenticated, service_role;

-- Onboarding checklist: optional "Zoom connected" step (connected, or skipped by the salesman). Never blocks completion.
CREATE OR REPLACE FUNCTION public.nl_rep_onboarding(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h nl_contractor_hires; em text; st nl_rep_onboarding_status; items jsonb := '[]'::jsonb;
  defs text[][] := array[
   ['logged_in','Logged in at least once'],
   ['contractor','Contractor record added'],
   ['docs','Paperwork signed'],
   ['w9','W-9 received'],
   ['territory','Territory assigned'],
   ['calendar','Booking calendar set up'],
   ['zoom','Own Zoom connected (optional — company Zoom is used otherwise)'],
   ['training','Started training'],
   ['leads','Leads pulled'],
   ['first_dial','First call made'],
   ['walkthrough','Walkthrough done (Dialer, My Leads, Calculator)'],
   ['roleplay','Role-played the call script with you'],
   ['tools','Added to team chat and shared tools']];
  i int; k text; auto boolean; man boolean;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only'; end if;
  select lower(email) into em from auth.users where id = p_user;
  select * into h from nl_contractor_hires where user_id = p_user or (user_id is null and lower(email) = em) order by created_at desc limit 1;
  for i in 1 .. array_length(defs, 1) loop
    k := defs[i][1];
    auto := case k
      when 'logged_in' then exists (select 1 from auth.users u where u.id = p_user and u.last_sign_in_at is not null)
      when 'contractor' then h.id is not null
      when 'docs' then coalesce(h.status in ('signed','active'), false)
      when 'w9' then h.w9_received_at is not null
      when 'territory' then exists (select 1 from nl_lead_territories t where t.rep_user_id = p_user and t.active)
      when 'calendar' then exists (select 1 from bdr_calendars c where c.user_id = p_user and c.calendar_type = 'sales' and c.is_template = false)
      when 'zoom' then exists (select 1 from nl_zoom_connections z where z.user_id = p_user)
      when 'training' then exists (select 1 from nl_training_progress p where p.user_id = p_user)
      when 'leads' then exists (select 1 from nl_bdr_leads l where l.user_id = p_user)
      when 'first_dial' then exists (select 1 from nl_bdr_dial_log d where d.bdr_user_id = p_user)
      else false end;
    select exists (select 1 from nl_rep_onboarding_items o where o.user_id = p_user and o.item_key = k and o.done) into man;
    items := items || jsonb_build_object('key', k, 'label', defs[i][2], 'auto', auto, 'manual', man, 'done', auto or man,
                                         'optional', k = 'zoom',
                                         'can_tick', k <> 'zoom' and (k in ('walkthrough','roleplay','tools') or not auto));
  end loop;
  select * into st from nl_rep_onboarding_status where user_id = p_user;
  return jsonb_build_object('items', items, 'completed_at', st.completed_at, 'completed_by', st.completed_by);
end $function$;

CREATE OR REPLACE FUNCTION public.nl_rep_onboarding_complete(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s jsonb;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'Admins only'; end if;
  s := public.nl_rep_onboarding(p_user);
  if exists (select 1 from jsonb_array_elements(s->'items') i
             where not (i->>'done')::boolean and not coalesce((i->>'optional')::boolean, false)) then
    raise exception 'Finish every item first';
  end if;
  insert into nl_rep_onboarding_status(user_id, completed_at, completed_by) values (p_user, now(), auth.uid())
  on conflict (user_id) do update set completed_at = now(), completed_by = auth.uid();
end $function$;