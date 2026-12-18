ALTER TABLE public.bdr_call_outcomes
  ADD COLUMN direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound','inbound'));

ALTER TABLE public.firm_bdr_call_outcomes
  ADD COLUMN direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound','inbound'));