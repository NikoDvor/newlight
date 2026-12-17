-- Forms wizard (Dec 17 2026): what happened to each of a lead's four forms beyond what the forms themselves record.
--   done     the form was filled in without its usual record (e.g. Discovery Meeting (1) with no meeting booked)
--   skipped  the stage was skipped on purpose, with a written reason (anyone who owns the lead, or an admin)
-- Forms: 1 Discovery Meeting · 2 Onboarding Prep · 3 Pay & Sign · 4 Activation Meeting. Rules: src/lib/formProgress.ts.

create table if not exists public.nl_lead_form_marks (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.nl_bdr_leads(id) on delete cascade,
  form smallint not null check (form between 1 and 4),
  status text not null check (status in ('done', 'skipped')),
  reason text,
  details jsonb not null default '{}'::jsonb,
  marked_by uuid,
  created_at timestamptz not null default now(),
  unique (lead_id, form),
  check (status <> 'skipped' or length(btrim(coalesce(reason, ''))) >= 5)
);
alter table public.nl_lead_form_marks enable row level security;
grant select on public.nl_lead_form_marks to authenticated;

-- Read: admins, and the salesman who owns the lead (same as reading the lead).
create policy "read own leads' form marks" on public.nl_lead_form_marks for select to authenticated using (
  private.is_admin_or_operator(auth.uid())
  or exists (select 1 from public.nl_bdr_leads l where l.id = lead_id and l.user_id = auth.uid() and l.released_at is null)
);

-- Mark a form done (filled without its usual record) or skip it with a reason. Moves the lead's pipeline stage
-- forward to match (never back), and writes the step on the lead's history.
create or replace function public.nl_mark_form(p_lead uuid, p_form int, p_status text, p_reason text default null, p_details jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l nl_bdr_leads; names text[] := array['Discovery Meeting (1)', 'Onboarding Prep (2)', 'Pay & Sign (3)', 'Activation Meeting (4)'];
  rank_now int; rank_to int; to_stage text;
begin
  if p_form not between 1 and 4 then raise exception 'Form must be 1 to 4'; end if;
  if p_status not in ('done', 'skipped') then raise exception 'Status must be done or skipped'; end if;
  if p_status = 'skipped' and length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Write why this stage is skipped'; end if;
  select * into l from nl_bdr_leads where id = p_lead for update;
  if not found then raise exception 'Lead not found'; end if;
  if not (private.is_admin_or_operator(auth.uid()) or (l.user_id = auth.uid() and l.released_at is null)) then
    raise exception 'Not your lead' using errcode = '42501';
  end if;

  insert into nl_lead_form_marks (lead_id, form, status, reason, details, marked_by)
  values (p_lead, p_form, p_status, nullif(btrim(coalesce(p_reason, '')), ''), coalesce(p_details, '{}'::jsonb), auth.uid())
  on conflict (lead_id, form) do update set status = excluded.status, reason = excluded.reason, details = excluded.details,
    marked_by = excluded.marked_by, created_at = now();

  -- Pipeline: 1 → warm, 2 → hot, 3 → won. Only forward; a lost lead stays lost.
  rank_now := case lower(coalesce(l.pipeline_stage, 'cold')) when 'won' then 3 when 'closed_won' then 3 when 'hot' then 2 when 'hot_lead' then 2
    when 'negotiation' then 2 when 'warm' then 1 when 'warm_lead' then 1 when 'appointment_booked' then 1 when 'proposal_sent' then 1 when 'lost' then 9 when 'closed_lost' then 9 else 0 end;
  rank_to := least(p_form, 3);
  to_stage := case rank_to when 1 then 'warm' when 2 then 'hot' else 'won' end;
  update nl_bdr_leads set
    pipeline_stage = case when rank_now < rank_to then to_stage else pipeline_stage end,
    outcome_history = coalesce(outcome_history, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'label', names[p_form] || case when p_status = 'skipped' then ' skipped: ' || btrim(p_reason) else ' done' || coalesce(' · ' || nullif(btrim(coalesce(p_reason, '')), ''), '') end,
      'timestamp', now(), 'by', auth.uid(), 'form', p_form, 'status', p_status)),
    updated_at = now()
  where id = p_lead;

  insert into audit_logs (user_id, client_id, action, module, status, metadata)
  values (auth.uid(), l.provisioned_client_id, 'lead_form_' || p_status, 'forms_wizard', 'done', jsonb_build_object('lead_id', p_lead, 'form', p_form, 'reason', p_reason));
  return jsonb_build_object('ok', true, 'stage', case when rank_now < rank_to then to_stage else l.pipeline_stage end);
end $$;
revoke all on function public.nl_mark_form(uuid, int, text, text, jsonb) from public, anon;
grant execute on function public.nl_mark_form(uuid, int, text, text, jsonb) to authenticated;

-- Undo a mark (a skip made by mistake). Never moves the stage back; that's done from the lead as before.
create or replace function public.nl_unmark_form(p_lead uuid, p_form int)
returns void language plpgsql security definer set search_path = public as $$
declare l nl_bdr_leads;
begin
  select * into l from nl_bdr_leads where id = p_lead;
  if not found then raise exception 'Lead not found'; end if;
  if not (private.is_admin_or_operator(auth.uid()) or (l.user_id = auth.uid() and l.released_at is null)) then
    raise exception 'Not your lead' using errcode = '42501';
  end if;
  delete from nl_lead_form_marks where lead_id = p_lead and form = p_form;
end $$;
revoke all on function public.nl_unmark_form(uuid, int) from public, anon;
grant execute on function public.nl_unmark_form(uuid, int) to authenticated;
