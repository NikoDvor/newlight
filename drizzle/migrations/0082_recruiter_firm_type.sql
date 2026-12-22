-- Recruiter accounts (Dec 22 2026): a fifth firm type, and placements as a kind of holding.
-- clients.firm_type gains 'recruiter'; firm_holdings.kind gains 'placement'
-- (household = candidate, provider = hiring firm, value_amount = base salary, premium_amount = fee,
--  opened_at = start date, renewal_at = guarantee end). Candidates are firm_households kind 'individual',
-- hiring firms kind 'business' (both already allowed). No data changes.
alter table public.clients drop constraint if exists clients_firm_type_valid;
alter table public.clients add constraint clients_firm_type_valid
  check (firm_type is null or firm_type = any (array['ria', 'hybrid', 'advisor', 'insurance', 'recruiter', 'agency']));

alter table public.firm_holdings drop constraint if exists firm_holdings_kind_check;
alter table public.firm_holdings add constraint firm_holdings_kind_check
  check (kind = any (array['account', 'policy', 'placement']));
