CREATE OR REPLACE FUNCTION public.nl_contractor_alerts_notify()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a jsonb; n int := 0;
begin
  for a in select * from jsonb_array_elements(nl_contractor_alerts()) loop
    if not exists (select 1 from notifications where linked_type = 'contractor_alert' and linked_id = a->>'key' and created_at > now() - interval '3 days') then
      insert into notifications (client_id, recipient_user_id, type, title, message, linked_type, linked_id, is_read)
      values (null, null, case when a->>'level' = 'urgent' then 'alert' else 'info' end,
              a->>'title', a->>'detail', 'contractor_alert', a->>'key', false);
      n := n + 1;
    end if;
  end loop;
  return n;
end $function$
;

UPDATE public.notifications SET client_id = NULL
 WHERE linked_type = 'contractor_alert' AND client_id = '00000000-0000-0000-0000-0000000000ff';