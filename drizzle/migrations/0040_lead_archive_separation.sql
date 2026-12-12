CREATE OR REPLACE FUNCTION public.admin_reassign_lead(_lead_id uuid, _new_user uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT private.is_admin_or_operator(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE='42501';
  END IF;
  -- An archived (released) lead belongs to nobody: it is never handed to a salesman again.
  UPDATE public.nl_bdr_leads
     SET user_id = _new_user, updated_at = now()
   WHERE id = _lead_id AND released_at IS NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_set_lead_stage(_lead_ids uuid[], _stage text)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare n int;
begin
  if not private.is_admin_or_operator(auth.uid()) then raise exception 'not authorized' using errcode = '42501'; end if;
  if _stage not in ('cold','warm','hot','lost') then raise exception 'Won comes from a paid and signed deal, not a manual change'; end if;
  update nl_bdr_leads set pipeline_stage = _stage, updated_at = now()
   where id = any(_lead_ids) and coalesce(pipeline_stage,'') <> 'won' and released_at is null;
  get diagnostics n = row_count;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.expire_stale_pipeline_leads()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_count integer;
BEGIN
  WITH updated AS (
    UPDATE public.nl_bdr_leads l
    SET pipeline_stage = 'expired_no_close_prep', status = 'inactive', updated_at = now()
    WHERE l.crm_deal_id IS NULL
      AND l.released_at IS NULL
      AND l.unattended_since IS NULL
      AND coalesce(l.pipeline_stage,'') = 'warm'
      AND coalesce(l.status,'') <> 'closed_lost'
      AND EXISTS (
        SELECT 1 FROM public.bdr_calendar_events e
        WHERE e.lead_id = l.id
          AND coalesce(e.meeting_kind, e.metadata->>'meeting_kind') = 'discovery'
          AND coalesce(e.attendance,'pending') NOT IN ('rescheduled','cancelled')
          AND e.starts_at < now() - interval '24 hours')
      AND NOT EXISTS (
        SELECT 1 FROM public.bdr_calendar_events e
        WHERE e.lead_id = l.id
          AND (e.meeting_kind IS NOT NULL OR e.metadata->>'meeting_kind' = 'discovery')
          AND coalesce(e.attendance,'pending') NOT IN ('rescheduled','cancelled')
          AND e.starts_at >= now() - interval '24 hours')
    RETURNING 1)
  SELECT count(*) INTO v_count FROM updated;
  RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.nl_dialer_find_by_phone(_digits text)
 RETURNS TABLE(lead_id uuid, matched_name text, matched_phone text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  with q as (select regexp_replace(coalesce(_digits, ''), '\D', '', 'g') d)
  select l.id, c.full_name, coalesce(c.mobile_phone, c.landline_phone, c.phone)
  from nl_bdr_leads l
  join nl_lead_pool_contacts c on c.firm_id = l.pool_firm_id
  cross join q
  where l.user_id = auth.uid() and l.released_at is null and length(q.d) >= 4
    and (regexp_replace(coalesce(c.mobile_phone, ''), '\D', '', 'g') like '%' || q.d || '%'
      or regexp_replace(coalesce(c.landline_phone, ''), '\D', '', 'g') like '%' || q.d || '%'
      or regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') like '%' || q.d || '%')
  limit 20
$function$;

CREATE INDEX IF NOT EXISTS nl_bdr_leads_archived_idx ON public.nl_bdr_leads (released_at DESC) WHERE released_at IS NOT NULL;