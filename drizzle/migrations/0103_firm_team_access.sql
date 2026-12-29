-- Firm teams (Dec 26 2026, Niko: firms customise and edit access and team layouts; NewLight sees and keeps everything).
-- Idempotent. No data is removed.
-- 1. firm_positions: a firm's own positions (add, rename, copy) with the pages each opens, its home page, sidebar order,
--    and whether it works only its own leads or manages the team. A built-in position name without a row keeps the
--    built-in access (src/lib/firmModules.ts positionAccess).
-- 2. firm_team_members: per-person extra / removed pages, sub-team, pause (access off, everything kept), backup person.
-- 3. Sub-teams (nl_sales_teams, client_id = the firm) get a manager; only team managers change them.
-- 4. Own-leads rule and team-manager rule also read custom positions. The built-in sales-rep rule can't be switched off.
-- 5. Pausing ends access like removing; resuming gives it back. Sellers and owners always get a calendar + booking link.
-- 6. firm_member_handoff moves a person's open leads and client tasks to a backup; firm_transfer_owner hands over ownership.
-- Every change is kept in firm_change_log (the zz_firm_change_log trigger), with sign-ins in firm_login_log.

CREATE TABLE IF NOT EXISTS public.firm_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  based_on text,
  modules text[],
  home text,
  nav_order text[] NOT NULL DEFAULT '{}',
  own_leads_only boolean NOT NULL DEFAULT false,
  manages_team boolean NOT NULL DEFAULT false,
  sells boolean NOT NULL DEFAULT false,
  sort integer NOT NULL DEFAULT 0,
  archived boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS firm_positions_name_key ON public.firm_positions (client_id, lower(btrim(name)));
ALTER TABLE public.firm_positions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm positions read" ON public.firm_positions;
CREATE POLICY "firm positions read" ON public.firm_positions FOR SELECT TO authenticated
  USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]));
DROP POLICY IF EXISTS "firm positions manage" ON public.firm_positions;
CREATE POLICY "firm positions manage" ON public.firm_positions FOR ALL TO authenticated
  USING (private.firm_can_manage_team((SELECT auth.uid()), client_id))
  WITH CHECK (private.firm_can_manage_team((SELECT auth.uid()), client_id));
DROP POLICY IF EXISTS "two-step sign-in" ON public.firm_positions;
CREATE POLICY "two-step sign-in" ON public.firm_positions AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT private.firm_mfa_ok())) WITH CHECK ((SELECT private.firm_mfa_ok()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_positions TO authenticated;
DROP TRIGGER IF EXISTS zz_firm_change_log ON public.firm_positions;
CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.firm_positions
  FOR EACH ROW EXECUTE FUNCTION private.firm_log_change();

ALTER TABLE public.nl_sales_teams ADD COLUMN IF NOT EXISTS manager_user_id uuid;
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS extra_modules text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS removed_modules text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS team_id uuid REFERENCES public.nl_sales_teams(id) ON DELETE SET NULL;
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS paused_at timestamptz;
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS paused_by uuid;
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS backup_user_id uuid;
ALTER TABLE public.firm_team_members ADD COLUMN IF NOT EXISTS left_at timestamptz;
DO $$ BEGIN
  ALTER TABLE public.firm_team_members DROP CONSTRAINT IF EXISTS firm_team_members_status_check;
  ALTER TABLE public.firm_team_members ADD CONSTRAINT firm_team_members_status_check CHECK (status IN ('added','invited','active','paused','removed'));
END $$;

-- Sub-teams in a firm: everyone on the firm reads them, only team managers change them.
DROP POLICY IF EXISTS "firm members manage own" ON public.nl_sales_teams;
DROP POLICY IF EXISTS "firm teams read" ON public.nl_sales_teams;
CREATE POLICY "firm teams read" ON public.nl_sales_teams FOR SELECT TO authenticated
  USING (client_id IS NOT NULL AND private.user_has_client_access((SELECT auth.uid()), client_id));
DROP POLICY IF EXISTS "firm teams manage" ON public.nl_sales_teams;
CREATE POLICY "firm teams manage" ON public.nl_sales_teams FOR ALL TO authenticated
  USING (client_id IS NOT NULL AND private.firm_can_manage_team((SELECT auth.uid()), client_id))
  WITH CHECK (client_id IS NOT NULL AND private.firm_can_manage_team((SELECT auth.uid()), client_id));
DROP POLICY IF EXISTS "firm members manage own" ON public.nl_sales_team_members;
DROP POLICY IF EXISTS "firm team members read" ON public.nl_sales_team_members;
CREATE POLICY "firm team members read" ON public.nl_sales_team_members FOR SELECT TO authenticated
  USING (client_id IS NOT NULL AND private.user_has_client_access((SELECT auth.uid()), client_id));
DROP POLICY IF EXISTS "firm team members manage" ON public.nl_sales_team_members;
CREATE POLICY "firm team members manage" ON public.nl_sales_team_members FOR ALL TO authenticated
  USING (client_id IS NOT NULL AND private.firm_can_manage_team((SELECT auth.uid()), client_id))
  WITH CHECK (client_id IS NOT NULL AND private.firm_can_manage_team((SELECT auth.uid()), client_id));

-- A person's custom position row, if any.
CREATE OR REPLACE FUNCTION private.firm_custom_position(_user_id uuid, _client_id uuid)
RETURNS public.firm_positions LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.* FROM public.firm_team_members m
  JOIN public.firm_positions p ON p.client_id = m.client_id AND lower(btrim(p.name)) = lower(btrim(m.position)) AND NOT p.archived
  WHERE m.client_id = _client_id AND m.user_id = _user_id AND m.status NOT IN ('removed','paused') LIMIT 1
$$;
REVOKE ALL ON FUNCTION private.firm_custom_position(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION private.firm_custom_position(uuid, uuid) TO authenticated;

-- Own leads only: the built-in sales positions always (can't be switched off), plus custom positions that say so.
CREATE OR REPLACE FUNCTION private.firm_is_salesperson(_user_id uuid, _client_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(private.firm_position(_user_id, _client_id) ~* '(sales rep|writing agent|producer|booker|assistant)', false)
    OR private.is_firm_rep(_user_id, _client_id)
    OR coalesce((private.firm_custom_position(_user_id, _client_id)).own_leads_only, false)
$$;

-- Team managers: admins, the owner role, the built-in manager positions, and custom positions that manage the team.
CREATE OR REPLACE FUNCTION private.firm_can_manage_team(_user_id uuid, _client_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT private.is_admin_or_operator(_user_id)
    OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = _user_id AND r.client_id = _client_id AND r.role = 'client_owner')
    OR EXISTS (SELECT 1 FROM public.firm_team_members m WHERE m.client_id = _client_id AND m.user_id = _user_id
               AND m.status NOT IN ('removed','paused') AND m.position ~* '(owner|operations|lead / senior)')
    OR EXISTS (SELECT 1 FROM public.firm_team_members m JOIN public.firm_positions p
               ON p.client_id = m.client_id AND lower(btrim(p.name)) = lower(btrim(m.position)) AND NOT p.archived AND p.manages_team
               WHERE m.client_id = _client_id AND m.user_id = _user_id AND m.status NOT IN ('removed','paused'))
$$;

-- Pause / resume in the same sync trigger as remove.
CREATE OR REPLACE FUNCTION public.firm_team_member_sync()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _uid uuid := new.user_id; _login boolean; _title text; _board boolean;
begin
  if _uid is null then
    select u.id into _uid from auth.users u where lower(u.email) = lower(new.email) limit 1;
    if _uid is not null then new.user_id := _uid; end if;
  end if;
  if new.status = 'paused' and new.paused_at is null then new.paused_at := now(); end if;
  if new.status <> 'paused' then new.paused_at := null; end if;
  if new.status = 'removed' and new.left_at is null then new.left_at := now(); end if;
  if _uid is null then return new; end if;
  _login := exists (select 1 from auth.users u where u.id = _uid);

  if new.status in ('removed', 'paused') then
    delete from public.user_roles r where r.user_id = _uid and r.client_id = new.client_id and r.role in ('client_owner', 'client_team', 'read_only');
    update public.employee_profiles set status = 'inactive', show_on_sales_board = false, updated_at = now() where user_id = _uid and client_id = new.client_id;
    update public.firm_employee_profiles set status = 'inactive', show_on_sales_board = false, updated_at = now() where user_id = _uid and client_id = new.client_id;
    return new;
  end if;

  -- Resumed after a pause: their login opens the firm again.
  if tg_op = 'UPDATE' and old.status = 'paused' and new.status in ('active', 'invited') and _login then
    insert into public.user_roles (user_id, role, client_id)
    select _uid, (case when new.position ~* 'owner' then 'client_owner' else 'client_team' end)::app_role, new.client_id
    where not exists (select 1 from public.user_roles r where r.user_id = _uid and r.client_id = new.client_id);
  end if;

  _title := coalesce(nullif(btrim(new.title), ''), new.position);
  _board := new.position ~* '(sales rep|writing agent|producer|booker|assistant)' or coalesce(new.sells, false)
    or exists (select 1 from public.firm_positions p where p.client_id = new.client_id and lower(btrim(p.name)) = lower(btrim(new.position)) and not p.archived and (p.sells or p.own_leads_only));

  insert into public.firm_employee_profiles (user_id, full_name, email, job_title, employee_role, status, client_id, show_on_sales_board, commission_eligible)
  values (_uid, coalesce(nullif(new.full_name, ''), new.email), new.email, _title,
          (case when new.position ~* 'owner' then 'client_owner' else 'client_team' end)::app_role, 'active', new.client_id, _board, false)
  on conflict (client_id, user_id) do update set
    full_name = excluded.full_name, email = excluded.email, job_title = excluded.job_title, status = 'active',
    show_on_sales_board = excluded.show_on_sales_board, updated_at = now();

  if _login then
    insert into public.employee_profiles (user_id, full_name, email, job_title, employee_role, status, client_id, show_on_sales_board, commission_eligible)
    values (_uid, coalesce(nullif(new.full_name, ''), new.email), new.email, _title,
            (case when new.position ~* 'owner' then 'client_owner' else 'client_team' end)::app_role, 'active', new.client_id, _board, false)
    on conflict (user_id) do update set
      full_name = excluded.full_name, email = excluded.email, job_title = excluded.job_title, status = 'active',
      show_on_sales_board = excluded.show_on_sales_board, updated_at = now()
    where public.employee_profiles.client_id = excluded.client_id;
  end if;
  return new;
end $function$;

-- Sellers and the owner always have a calendar and booking link (the browser step could fail silently).
CREATE OR REPLACE FUNCTION private.firm_member_calendar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare _tz text; _first text;
begin
  if new.user_id is null or new.status in ('removed', 'paused') then return new; end if;
  if not (new.position ~* '(owner|sales rep|writing agent|producer|booker|assistant)' or coalesce(new.sells, false)
          or exists (select 1 from public.firm_positions p where p.client_id = new.client_id and lower(btrim(p.name)) = lower(btrim(new.position)) and not p.archived and (p.sells or p.own_leads_only))) then
    return new;
  end if;
  if exists (select 1 from public.firm_bdr_calendars c where c.client_id = new.client_id and c.user_id = new.user_id and coalesce(c.is_template, false) = false) then return new; end if;
  select timezone into _tz from public.clients where id = new.client_id;
  _first := coalesce(nullif(split_part(btrim(coalesce(new.full_name, '')), ' ', 1), ''), 'My');
  insert into public.firm_bdr_calendars (client_id, user_id, name, availability, timezone, booking_title)
  values (new.client_id, new.user_id, _first || '''s Calendar',
    '{"mon":{"enabled":true,"start":"09:00","end":"17:00"},"tue":{"enabled":true,"start":"09:00","end":"17:00"},"wed":{"enabled":true,"start":"09:00","end":"17:00"},"thu":{"enabled":true,"start":"09:00","end":"17:00"},"fri":{"enabled":true,"start":"09:00","end":"17:00"},"sat":{"enabled":false,"start":"09:00","end":"17:00"},"sun":{"enabled":false,"start":"09:00","end":"17:00"}}'::jsonb,
    coalesce(_tz, 'America/Los_Angeles'), 'Book a meeting');
  return new;
exception when others then
  return new; -- a calendar problem never blocks saving the team member
end $$;
DROP TRIGGER IF EXISTS firm_member_calendar ON public.firm_team_members;
CREATE TRIGGER firm_member_calendar AFTER INSERT OR UPDATE OF user_id, status, position, sells ON public.firm_team_members
  FOR EACH ROW EXECUTE FUNCTION private.firm_member_calendar();
-- Everyone already on a team gets theirs now.
UPDATE public.firm_team_members SET sells = sells WHERE user_id IS NOT NULL AND status NOT IN ('removed', 'paused');

-- Hand a person's open leads and client tasks to a backup (when they leave, pause or go on leave).
CREATE OR REPLACE FUNCTION public.firm_member_handoff(p_member_id uuid, p_to_user uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare m public.firm_team_members; _leads int := 0; _tasks int := 0;
begin
  select * into m from public.firm_team_members where id = p_member_id;
  if m.id is null then raise exception 'Not found'; end if;
  if not private.firm_can_manage_team(auth.uid(), m.client_id) then raise exception 'Only team managers can hand off work'; end if;
  if m.user_id is null then return jsonb_build_object('leads', 0, 'tasks', 0); end if;
  if not exists (select 1 from public.firm_team_members b where b.client_id = m.client_id and b.user_id = p_to_user and b.status in ('active','invited')) then
    raise exception 'The backup must be an active member of this firm';
  end if;
  update public.firm_nl_bdr_leads set user_id = p_to_user, updated_at = now()
    where client_id = m.client_id and user_id = m.user_id and released_at is null;
  get diagnostics _leads = row_count;
  update public.firm_monitor_items set assigned_to = p_to_user
    where client_id = m.client_id and assigned_to = m.user_id and status = 'open';
  get diagnostics _tasks = row_count;
  update public.firm_team_members set backup_user_id = p_to_user, updated_at = now() where id = m.id;
  return jsonb_build_object('leads', _leads, 'tasks', _tasks);
end $$;
REVOKE ALL ON FUNCTION public.firm_member_handoff(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_member_handoff(uuid, uuid) TO authenticated;

-- Hand over ownership: only NewLight staff or the current owner.
CREATE OR REPLACE FUNCTION public.firm_transfer_owner(p_client_id uuid, p_to_member uuid, p_old_owner_position text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare t public.firm_team_members;
begin
  if not (private.is_admin_or_operator(auth.uid())
          or exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.client_id = p_client_id and r.role = 'client_owner')) then
    raise exception 'Only the owner or NewLight can hand over ownership';
  end if;
  select * into t from public.firm_team_members where id = p_to_member and client_id = p_client_id and status in ('active','invited');
  if t.id is null or t.user_id is null then raise exception 'Pick someone who has a login on this team'; end if;
  if coalesce(btrim(p_old_owner_position), '') = '' or p_old_owner_position ~* 'owner' then raise exception 'Pick the old owner''s new position'; end if;
  update public.firm_team_members set position = p_old_owner_position, updated_at = now()
    where client_id = p_client_id and id <> t.id and status <> 'removed' and position ~* 'owner';
  update public.user_roles set role = 'client_team' where client_id = p_client_id and role = 'client_owner' and user_id <> t.user_id;
  update public.firm_team_members set position = 'Owner / principal', updated_at = now() where id = t.id;
  update public.user_roles set role = 'client_owner' where client_id = p_client_id and user_id = t.user_id and role in ('client_team','read_only');
  insert into public.user_roles (user_id, role, client_id) select t.user_id, 'client_owner'::app_role, p_client_id
    where not exists (select 1 from public.user_roles r where r.user_id = t.user_id and r.client_id = p_client_id);
end $$;
REVOKE ALL ON FUNCTION public.firm_transfer_owner(uuid, uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.firm_transfer_owner(uuid, uuid, text) TO authenticated;

-- Sub-team changes in a firm are kept too (NewLight's own teams, client_id null, are skipped by the log function).
DROP TRIGGER IF EXISTS zz_firm_change_log ON public.nl_sales_teams;
CREATE TRIGGER zz_firm_change_log AFTER INSERT OR UPDATE OR DELETE ON public.nl_sales_teams
  FOR EACH ROW EXECUTE FUNCTION private.firm_log_change();
