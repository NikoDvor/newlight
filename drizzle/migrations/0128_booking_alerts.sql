-- Dec 30 2026 (Niko): every booking on a firm's booking page or regular meeting link alerts the calendar owner at once:
-- a bell item in the app and a phone push (push_on_notification). Text + email to the owner and the booker's
-- confirmation are sent by the firm meeting messages function.
create or replace function private.firm_booking_alert() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare who text; tz text; whn text;
begin
  if new.source is distinct from 'booking_form' or new.client_id is null then return new; end if;
  select coalesce(a.name, 'Someone') into who from firm_bdr_meeting_attendees a where a.event_id = new.id limit 1;
  who := coalesce(who, nullif(new.metadata->>'first_name', '') || ' ' || coalesce(new.metadata->>'last_name', ''), regexp_replace(new.title, '^[^·]*·\s*', ''));
  select coalesce(c.timezone, 'America/Los_Angeles') into tz from firm_bdr_calendars c where c.id = new.calendar_id;
  whn := to_char(new.starts_at at time zone coalesce(tz, 'America/Los_Angeles'), 'Dy Mon FMDD, FMHH12:MI AM');
  perform private.firm_notify(new.client_id, new.user_id, 'meeting_booked',
    'New booking: ' || coalesce(who, 'a new meeting'),
    whn || case when new.lead_id is null then ' · regular meeting' else ' · booking page' end, 'firm_calendar_event', new.id::text);
  -- Send the owner's text + email and the booker's confirmation now (pg_net runs after the booking commits).
  begin
    perform net.http_post(timeout_milliseconds := 60000,
      url := 'https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/firm-meeting-messages',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'NL_BILLING_CRON_SECRET' limit 1)),
      body := '{}'::jsonb);
  exception when others then null;
  end;
  return new;
exception when others then return new;
end $$;
revoke all on function private.firm_booking_alert() from public, anon, authenticated;
drop trigger if exists zz_firm_booking_alert on public.firm_bdr_calendar_events;
create trigger zz_firm_booking_alert after insert on public.firm_bdr_calendar_events for each row execute function private.firm_booking_alert();

-- The phone push opens the calendar for a booking alert (keep in step with src/lib/firmNotes.ts firmNoteLink).
CREATE OR REPLACE FUNCTION public.push_targets(p_notification uuid)
 RETURNS TABLE(user_id uuid, endpoint text, p256dh text, auth text, title text, message text, url text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH n AS (SELECT * FROM notifications WHERE id = p_notification),
  who AS (
    SELECT n.recipient_user_id u FROM n WHERE n.recipient_user_id IS NOT NULL
    UNION SELECT r.user_id FROM n, user_roles r WHERE n.recipient_user_id IS NULL AND n.client_id IS NULL AND r.role::text = 'admin'
    UNION SELECT m.user_id FROM n, firm_team_members m WHERE n.recipient_user_id IS NULL AND n.client_id IS NOT NULL
      AND m.client_id = n.client_id AND m.user_id IS NOT NULL AND coalesce(m.status, 'active') NOT IN ('removed', 'paused')
      AND private.firm_can_manage_team(m.user_id, n.client_id)
  )
  SELECT s.user_id, s.endpoint, s.p256dh, s.auth, n.title, n.message,
    CASE
      WHEN n.client_id IS NULL AND n.linked_type = 'client' AND n.linked_id IS NOT NULL THEN '/admin/client-overview/' || n.linked_id
      WHEN n.client_id IS NULL THEN '/admin/notifications'
      WHEN n.linked_type IN ('svc_record', 'svc_asset') THEN '/firm/growth/compliance'
      WHEN n.linked_type = 'svc_work_item' THEN '/firm/growth'
      WHEN n.linked_type = 'client_report' THEN '/firm/growth/reports'
      WHEN n.linked_type = 'firm_calendar_event' THEN '/firm/my/calendar'
      WHEN n.linked_type IN ('firm_nl_bdr_lead', 'nl_bdr_lead') AND n.linked_id IS NOT NULL THEN '/firm/lead-organization?lead=' || n.linked_id
      ELSE '/firm' END
  FROM who JOIN push_subscriptions s ON s.user_id = who.u, n
  WHERE s.failures < 5
$function$;
