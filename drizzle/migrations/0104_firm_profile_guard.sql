-- Firm team managers can pause, resume, remove and re-position their own people (Dec 26 2026). The sales-board /
-- commission / call-target guard on employee_profiles stays admin-only for NewLight's own people (client_id null);
-- a firm's own profiles (client_id = the firm) may be changed by that firm's team managers, which the
-- firm_team_member_sync trigger does when someone is paused, removed or changes position. Idempotent.
CREATE OR REPLACE FUNCTION public.nl_employee_profile_admin_fields_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if (new.commission_eligible is distinct from old.commission_eligible
      or new.show_on_sales_board is distinct from old.show_on_sales_board
      or new.daily_call_target is distinct from old.daily_call_target)
     and auth.uid() is not null
     and not private.has_role(auth.uid(), 'admin'::app_role)
     and not (old.client_id is not null and new.commission_eligible is not distinct from old.commission_eligible
              and new.daily_call_target is not distinct from old.daily_call_target
              and private.firm_can_manage_team(auth.uid(), old.client_id)) then
    raise exception 'Only an admin can change this';
  end if;
  return new;
end $function$;
