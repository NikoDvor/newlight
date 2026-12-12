ALTER TABLE public.nl_billing_schedule
  ADD COLUMN IF NOT EXISTS wire_received_on date,
  ADD COLUMN IF NOT EXISTS wire_amount_received numeric,
  ADD COLUMN IF NOT EXISTS wire_confirmation text,
  ADD COLUMN IF NOT EXISTS wire_note text;