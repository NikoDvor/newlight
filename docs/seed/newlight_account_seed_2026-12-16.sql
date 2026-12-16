-- NewLight Account (Dec 16 2026): NewLight's showcase sub account, an exact copy of the admin with its own data.
-- Run once, in parts, via the database console. Nothing here touches the admin's data (nl_* / crm_* rows of NewLight).
-- Phone numbers use the fictional 555-01xx range and the account is flagged demo, so no message is ever sent.

-- ── Part 1: account, team, calendars ──
update clients set firm_type = 'agency', service_package = 'enterprise', is_demo = true, updated_at = now()
where id = '6e1a0c00-0000-4000-8000-00000000a001';

insert into firm_team_members (id, client_id, full_name, email, phone, position, license, states, user_id, status, invited_at)
values
  ('a1000000-0000-4000-8000-000000000001', '6e1a0c00-0000-4000-8000-00000000a001', 'Niko Dvortcsak', 'niko@newlightgen.com', '8055550101', 'Owner / principal', null, 'CA', 'a1000000-0000-4000-8000-0000000000a1', 'active', '2025-02-10'),
  ('a1000000-0000-4000-8000-000000000002', '6e1a0c00-0000-4000-8000-00000000a001', 'Jordan Sunia', 'jordan@newlightgen.com', '8055550102', 'Head of operations', null, 'CA', 'a1000000-0000-4000-8000-0000000000a2', 'active', '2025-02-10'),
  ('a1000000-0000-4000-8000-000000000003', '6e1a0c00-0000-4000-8000-00000000a001', 'Marcus Reid', 'marcus@newlightgen.com', '8055550103', 'Sales rep (salesman)', null, 'CA, AZ, NV', 'a1000000-0000-4000-8000-0000000000a3', 'active', '2025-02-17'),
  ('a1000000-0000-4000-8000-000000000004', '6e1a0c00-0000-4000-8000-00000000a001', 'Ava Chen', 'ava@newlightgen.com', '8055550104', 'Sales rep (salesman)', null, 'CA, WA, OR', 'a1000000-0000-4000-8000-0000000000a4', 'active', '2025-03-03'),
  ('a1000000-0000-4000-8000-000000000005', '6e1a0c00-0000-4000-8000-00000000a001', 'Tyler Brooks', 'tyler@newlightgen.com', '8055550105', 'Sales rep (salesman)', null, 'TX, OK, CO', 'a1000000-0000-4000-8000-0000000000a5', 'active', '2025-05-12'),
  ('a1000000-0000-4000-8000-000000000006', '6e1a0c00-0000-4000-8000-00000000a001', 'Sofia Alvarez', 'sofia@newlightgen.com', '8055550106', 'Sales rep (salesman)', null, 'FL, GA, NC', 'a1000000-0000-4000-8000-0000000000a6', 'active', '2025-08-04'),
  ('a1000000-0000-4000-8000-000000000007', '6e1a0c00-0000-4000-8000-00000000a001', 'Ethan Park', 'ethan@newlightgen.com', '8055550107', 'Sales rep (salesman)', null, 'NY, NJ, MA', 'a1000000-0000-4000-8000-0000000000a7', 'active', '2026-01-12'),
  ('a1000000-0000-4000-8000-000000000008', '6e1a0c00-0000-4000-8000-00000000a001', 'Priya Nair', 'priya@newlightgen.com', '8055550108', 'Service team', null, null, 'a1000000-0000-4000-8000-0000000000a8', 'active', '2025-06-02')
on conflict do nothing;
update firm_employee_profiles set daily_call_target = 60, created_at = m.invited_at, avatar_url = null
from firm_team_members m where m.user_id = firm_employee_profiles.user_id and m.client_id = firm_employee_profiles.client_id and m.client_id = '6e1a0c00-0000-4000-8000-00000000a001';

insert into firm_bdr_calendars (id, user_id, name, client_id, timezone, booking_title, booking_active)
select ('b1000000-0000-4000-8000-0000000000' || right(m.user_id::text, 2))::uuid, m.user_id, m.full_name, m.client_id, 'America/Los_Angeles', 'Meet with ' || split_part(m.full_name, ' ', 1), true
from firm_team_members m where m.client_id = '6e1a0c00-0000-4000-8000-00000000a001' and m.position ~* 'sales rep|owner'
on conflict do nothing;

-- ── Part 2: deals (the account's existing 882, now on its own sales tables) + the deal that passed $1M ──
-- Each deal goes to a salesman who had started by then (Niko closes a share himself).
create temp table if not exists _reps as
select user_id, invited_at::date as since, row_number() over (order by invited_at, full_name) as n
from firm_team_members where client_id = '6e1a0c00-0000-4000-8000-00000000a001' and position ~* 'sales rep|owner';

do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'crm_deals'
    and exists (select 1 from information_schema.columns f where f.table_schema = 'public' and f.table_name = 'firm_crm_deals' and f.column_name = c.column_name);
  execute format('insert into firm_crm_deals (%s) select %s from crm_deals where client_id = %L on conflict do nothing', cols, cols, '6e1a0c00-0000-4000-8000-00000000a001');
end $$;

update firm_crm_deals d set assigned_user = r.user_id, closer_user_id = case when d.pipeline_stage = 'closed_won' then r.user_id end
from lateral (
  select user_id from _reps where since <= d.created_at::date
  order by (abs(hashtext(d.id::text)) % 97) * n % 97, n limit 1
) r
where d.client_id = '6e1a0c00-0000-4000-8000-00000000a001';

insert into firm_crm_deals (id, client_id, deal_name, deal_value, initial_fee, recurring_fee, avg_client_value, pipeline_stage, status, package, interest_type,
  pricing_model, billing_cadence, close_date, expected_close_date, close_probability, created_at, updated_at, paid_signed_at, pay_sign_status, lead_source,
  assigned_user, closer_user_id, setup_method, has_guarantee, revenue_auto_logged, plan_preview, price_approval_status, qualification_status, urgency_level)
values ('c1000000-0000-4000-8000-000000000001', '6e1a0c00-0000-4000-8000-00000000a001', 'Pacific Crest Wealth Advisors – Enterprise', 74990, 24990, 5000, 25000,
  'closed_won', 'won', 'enterprise', 'Enterprise', 'retainer', 'monthly', '2026-12-15', '2026-12-15', 100, '2026-11-12 17:30+00', '2026-12-15 21:10+00',
  '2026-12-15 21:10+00', 'paid', 'Cold call', 'a1000000-0000-4000-8000-0000000000a3', 'a1000000-0000-4000-8000-0000000000a3', 'wire', false, true,
  '{"firstYearTotal": 74990}'::jsonb, 'not_needed', 'qualified', 'high')
on conflict do nothing;
update firm_crm_deals set paid_signed_at = coalesce(paid_signed_at, (close_date::timestamp + interval '18 hours')), pay_sign_status = 'paid'
where client_id = '6e1a0c00-0000-4000-8000-00000000a001' and pipeline_stage = 'closed_won';

-- ── Part 3: leads. One per deal (same firm), plus the cold list the salesmen dialed ──
select setseed(0.161226);
insert into firm_nl_bdr_leads (id, user_id, client_id, business_name, owner_name, phone, phone_normalized, city, state, niche, lead_source, source_type,
  status, pipeline_stage, crm_deal_id, called, created_at, updated_at, dialed_at, meeting_booked, estimated_annual_value, outreach_channel)
select gen_random_uuid(), d.assigned_user, d.client_id, split_part(d.deal_name, ' – ', 1),
  (array['Michael','Sarah','David','Jennifer','Robert','Lisa','James','Karen','John','Amanda','Brian','Michelle','Kevin','Laura','Steven','Rachel','Daniel','Nicole','Greg','Julie'])[1 + abs(hashtext(d.id::text)) % 20]
    || ' ' || (array['Hartley','Nguyen','Patel','Morrison','Caldwell','Bennett','Romero','Fischer','Lawson','Okafor','Whitaker','Sandoval','Brennan','Kaplan','Delgado','Foster','Mercer','Tanaka','Holloway','Vance'])[1 + abs(hashtext(d.id::text || 'l')) % 20],
  p.ph, p.ph, c.city, c.st, (array['RIA','RIA','Hybrid','Advisor','Insurance'])[1 + abs(hashtext(d.id::text || 'n')) % 5],
  coalesce(d.lead_source, 'Cold call'), 'csv',
  case d.pipeline_stage when 'closed_won' then 'Won' when 'closed_lost' then 'Lost' when 'new_lead' then 'new_lead' when 'contacted' then (array['Didn''t Answer','Need to Think','Gatekeeper','Said They Would Reach Out','Not Interested'])[1 + abs(hashtext(d.id::text || 's')) % 5] else 'Schedule Callback' end,
  case d.pipeline_stage when 'closed_won' then 'won' when 'closed_lost' then 'lost' when 'new_lead' then 'cold' when 'contacted' then 'cold' when 'qualified' then 'warm' else 'hot' end,
  d.id, d.pipeline_stage <> 'new_lead', d.created_at, d.updated_at, case when d.pipeline_stage <> 'new_lead' then d.created_at + interval '2 hours' end,
  case when d.pipeline_stage in ('appointment_booked','proposal_sent','negotiation','closed_won','closed_lost') then 'form1' end,
  nullif(d.deal_value, 0), 'dialer'
from firm_crm_deals d
cross join lateral (select '(' || (array['805','818','310','602','702','206','503','512','214','303','305','404','704','212','201','617'])[1 + abs(hashtext(d.id::text || 'a')) % 16] || ') 555-01' || lpad((abs(hashtext(d.id::text || 'p')) % 100)::text, 2, '0') as ph) p
cross join lateral (select (array['Santa Barbara','Ventura','Thousand Oaks','Los Angeles','San Diego','Irvine','Phoenix','Scottsdale','Las Vegas','Seattle','Portland','Austin','Dallas','Denver','Miami','Tampa','Atlanta','Charlotte','New York','Boston'])[i] as city,
  (array['CA','CA','CA','CA','CA','CA','AZ','AZ','NV','WA','OR','TX','TX','CO','FL','FL','GA','NC','NY','MA'])[i] as st
  from (select 1 + abs(hashtext(d.id::text || 'c')) % 20 as i) x) c
where d.client_id = '6e1a0c00-0000-4000-8000-00000000a001'
  and not exists (select 1 from firm_nl_bdr_leads l where l.crm_deal_id = d.id);

insert into firm_nl_bdr_leads (id, user_id, client_id, business_name, owner_name, phone, phone_normalized, city, state, niche, lead_source, source_type,
  status, pipeline_stage, called, created_at, updated_at, dialed_at, outreach_channel)
select gen_random_uuid(), r.user_id, '6e1a0c00-0000-4000-8000-00000000a001',
  (array['Harbor','Summit','Oak Ridge','Bayview','Granite','Pinecrest','Silverline','Meridian','Keystone','Coastal','Redwood','Lakeside','Crestview','Ironwood','Sterling','Horizon','Westbrook','Anchor','Clearwater','Mission'])[1 + (g % 20)]
    || ' ' || (array['Wealth Partners','Financial Group','Advisors','Capital Management','Wealth Management','Financial Planning','Retirement Partners','Insurance Group','Private Wealth','Financial'])[1 + ((g / 20) % 10)]
    || case when g >= 200 then ' ' || (array['of ' || c.city, 'LLC', '& Co.', 'Inc.'])[1 + (g / 200) % 4] else '' end,
  (array['Michael','Sarah','David','Jennifer','Robert','Lisa','James','Karen','John','Amanda','Brian','Michelle','Kevin','Laura','Steven','Rachel','Daniel','Nicole','Greg','Julie'])[1 + (g * 7) % 20]
    || ' ' || (array['Hartley','Nguyen','Patel','Morrison','Caldwell','Bennett','Romero','Fischer','Lawson','Okafor','Whitaker','Sandoval','Brennan','Kaplan','Delgado','Foster','Mercer','Tanaka','Holloway','Vance'])[1 + (g * 13) % 20],
  p.ph, p.ph, c.city, c.st, (array['RIA','RIA','Hybrid','Advisor','Insurance'])[1 + g % 5], 'AdvizorPro', 'csv',
  o.status, case when o.status in ('Schedule Callback') then 'hot' when o.status in ('Need to Think','Said They Would Reach Out','Need to Talk to Someone') then 'warm' else 'cold' end,
  o.status <> 'new_lead', t.created, t.created + interval '3 days', case when o.status <> 'new_lead' then t.created + interval '1 day' end, 'dialer'
from generate_series(0, 1899) g
cross join lateral (select ('2025-03-01'::date + ((g * 653) % 650))::timestamp + interval '16 hours' as created) t
cross join lateral (select user_id from _reps where since <= t.created::date order by (g * n) % 7, n limit 1) r
cross join lateral (select '(' || (array['805','818','310','602','702','206','503','512','214','303','305','404','704','212','201','617'])[1 + (g * 3) % 16] || ') 555-01' || lpad(((g * 37) % 100)::text, 2, '0') as ph) p
cross join lateral (select (array['Santa Barbara','Ventura','Thousand Oaks','Los Angeles','San Diego','Irvine','Phoenix','Scottsdale','Las Vegas','Seattle','Portland','Austin','Dallas','Denver','Miami','Tampa','Atlanta','Charlotte','New York','Boston'])[1 + (g * 11) % 20] as city,
  (array['CA','CA','CA','CA','CA','CA','AZ','AZ','NV','WA','OR','TX','TX','CO','FL','FL','GA','NC','NY','MA'])[1 + (g * 11) % 20] as st) c
cross join lateral (select (array['new_lead','new_lead','Didn''t Answer','Didn''t Answer','Didn''t Answer','Gatekeeper','Didn''t Get Past Gatekeeper','Not Interested','Already Have Someone','Need to Think','Too Expensive','What''s Your Pricing','In-House Team','Said They Would Reach Out','Schedule Callback','Don''t See the Value'])[1 + (g * 5) % 16] as status) o;

-- ── Part 4: meetings and outcomes for every deal that reached a meeting ──
insert into firm_bdr_calendar_events (id, user_id, calendar_id, title, starts_at, ends_at, lead_id, source, meeting_kind, attendance, client_id, created_at, updated_at, meeting_sequence, attempt_number, reschedule_count, is_extra)
select gen_random_uuid(), l.user_id, ('b1000000-0000-4000-8000-0000000000' || right(l.user_id::text, 2))::uuid,
  'Discovery · ' || l.business_name, k.at, k.at + interval '45 minutes', l.id, 'booking_form', 'discovery',
  case when k.at > now() then 'pending' when abs(hashtext(l.id::text || 'ns')) % 9 = 0 and d.pipeline_stage = 'appointment_booked' then 'no_show' else 'attended' end,
  l.client_id, l.created_at + interval '1 day', k.at, 1, 1, 0, false
from firm_nl_bdr_leads l join firm_crm_deals d on d.id = l.crm_deal_id
cross join lateral (select case when d.pipeline_stage = 'appointment_booked' then now() + ((abs(hashtext(l.id::text)) % 12) + 1) * interval '1 day' + interval '1 hour'
  else greatest(l.created_at + interval '5 days', least(coalesce(d.close_date::timestamp, d.updated_at) - interval '12 days', now() - interval '1 day')) end as at) k
where l.client_id = '6e1a0c00-0000-4000-8000-00000000a001' and d.pipeline_stage in ('appointment_booked','proposal_sent','negotiation','closed_won','closed_lost')
  and not exists (select 1 from firm_bdr_calendar_events e where e.lead_id = l.id and e.meeting_kind = 'discovery');

insert into firm_bdr_calendar_events (id, user_id, calendar_id, title, starts_at, ends_at, lead_id, source, meeting_kind, attendance, client_id, created_at, updated_at, meeting_sequence, attempt_number, reschedule_count, is_extra)
select gen_random_uuid(), l.user_id, ('b1000000-0000-4000-8000-0000000000' || right(l.user_id::text, 2))::uuid,
  'Closing · ' || l.business_name, k.at, k.at + interval '60 minutes', l.id, 'manual', 'closing',
  case when k.at > now() then 'pending' else 'attended' end, l.client_id, k.at - interval '6 days', k.at, 2, 1, 0, false
from firm_nl_bdr_leads l join firm_crm_deals d on d.id = l.crm_deal_id
cross join lateral (select case when d.pipeline_stage in ('proposal_sent','negotiation') then now() + ((abs(hashtext(l.id::text || 'c')) % 9) + 1) * interval '1 day' + interval '2 hours'
  else least(coalesce(d.close_date::timestamp + interval '15 hours', d.updated_at), now() - interval '2 hours') end as at) k
where l.client_id = '6e1a0c00-0000-4000-8000-00000000a001' and d.pipeline_stage in ('proposal_sent','negotiation','closed_won','closed_lost')
  and not exists (select 1 from firm_bdr_calendar_events e where e.lead_id = l.id and e.meeting_kind = 'closing');

insert into firm_bdr_meeting_outcomes (client_id, event_id, lead_id, rep_user_id, meeting_kind, attempt_number, attendance, result, primary_lost_reason, lost_reasons, logged_at, meeting_sequence)
select e.client_id, e.id, e.lead_id, e.user_id, e.meeting_kind, 1, e.attendance,
  case when e.attendance = 'no_show' then 'rescheduled'
       when e.meeting_kind = 'discovery' then 'another_meeting'
       when d.pipeline_stage = 'closed_won' then 'won' else 'lost' end,
  case when e.meeting_kind = 'closing' and d.pipeline_stage = 'closed_lost' then (array['Price','Timing','Went with another agency','In-house marketing','No decision'])[1 + abs(hashtext(e.id::text)) % 5] end,
  case when e.meeting_kind = 'closing' and d.pipeline_stage = 'closed_lost' then array[(array['Price','Timing','Went with another agency','In-house marketing','No decision'])[1 + abs(hashtext(e.id::text)) % 5]] end,
  e.ends_at + interval '10 minutes', e.meeting_sequence
from firm_bdr_calendar_events e join firm_nl_bdr_leads l on l.id = e.lead_id join firm_crm_deals d on d.id = l.crm_deal_id
where e.client_id = '6e1a0c00-0000-4000-8000-00000000a001' and e.attendance in ('attended','no_show')
  and not exists (select 1 from firm_bdr_meeting_outcomes o where o.event_id = e.id);

-- ── Part 5: dials (each worked lead called 1–7 times on weekdays after it was added) ──
insert into firm_nl_bdr_dial_log (bdr_user_id, lead_id, dialed_at, created_at, client_id)
select l.user_id, l.id, x.at, x.at, l.client_id
from firm_nl_bdr_leads l
cross join lateral (select 1 + abs(hashtext(l.id::text || 'd')) % 7 as n) c
cross join lateral generate_series(1, c.n) k
cross join lateral (select l.created_at + ((k - 1) * 3 + (abs(hashtext(l.id::text || k)) % 3)) * interval '1 day' + ((abs(hashtext(l.id::text || k || 'h')) % 480)) * interval '1 minute' as at) x
where l.client_id = '6e1a0c00-0000-4000-8000-00000000a001' and l.called
  and extract(isodow from x.at) < 6 and x.at < now()
  and not exists (select 1 from firm_nl_bdr_dial_log z where z.lead_id = l.id);
update firm_nl_bdr_leads l set dialed_at = z.last from (select lead_id, max(dialed_at) last from firm_nl_bdr_dial_log where client_id = '6e1a0c00-0000-4000-8000-00000000a001' group by 1) z where z.lead_id = l.id;

-- ── Part 6: clients (every won deal) and open tasks ──
insert into firm_households (client_id, name, kind, status, stage, primary_phone, city, state, advisor_user_id, source, value_amount, last_contact_at, review_every_months, created_at, updated_at)
select d.client_id, split_part(d.deal_name, ' – ', 1), 'client', 'active', 'active', l.phone, l.city, l.state, d.assigned_user, coalesce(d.lead_source, 'Cold call'), d.deal_value,
  least(now(), d.close_date::timestamp + interval '30 days'), 3, d.close_date::timestamp + interval '18 hours', now()
from firm_crm_deals d left join firm_nl_bdr_leads l on l.crm_deal_id = d.id
where d.client_id = '6e1a0c00-0000-4000-8000-00000000a001' and d.pipeline_stage = 'closed_won'
  and not exists (select 1 from firm_households h where h.client_id = d.client_id and h.name = split_part(d.deal_name, ' – ', 1));

insert into firm_crm_tasks (client_id, title, due_date, status, assigned_user, priority, deal_id, created_at, task_category)
select d.client_id, (array['Send proposal recap','Follow up on pricing questions','Confirm decision-maker for closing call','Send case study','Check in after discovery'])[1 + abs(hashtext(d.id::text)) % 5] || ' · ' || split_part(d.deal_name, ' – ', 1),
  now() + ((abs(hashtext(d.id::text || 't')) % 10) - 3) * interval '1 day', 'open', d.assigned_user, (array['high','medium','medium','low'])[1 + abs(hashtext(d.id::text || 'p')) % 4], d.id, now() - interval '4 days', 'follow_up'
from firm_crm_deals d
where d.client_id = '6e1a0c00-0000-4000-8000-00000000a001' and d.pipeline_stage in ('appointment_booked','proposal_sent','negotiation','qualified')
  and not exists (select 1 from firm_crm_tasks t where t.deal_id = d.id);
