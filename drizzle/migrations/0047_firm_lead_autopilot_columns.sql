alter table public.firm_lead_rules add column if not exists auto_refill boolean not null default true;
alter table public.firm_lead_rules add column if not exists refill_below integer;