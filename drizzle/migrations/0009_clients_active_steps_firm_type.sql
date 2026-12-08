ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS active_steps smallint[] NOT NULL DEFAULT '{}'::smallint[],
  ADD COLUMN IF NOT EXISTS firm_type text;
ALTER TABLE public.clients ADD CONSTRAINT clients_active_steps_valid CHECK (active_steps <@ ARRAY[1,2,3]::smallint[]);
ALTER TABLE public.clients ADD CONSTRAINT clients_firm_type_valid CHECK (firm_type IS NULL OR firm_type IN ('ria','hybrid','advisor','insurance'));
COMMENT ON COLUMN public.clients.active_steps IS 'NewLight steps the client pays for: 1 Get Found, 2 Fill the Calendar, 3 Win the Client (Command Center app). Set on Form 4 (activation). Empty = not set yet.';
COMMENT ON COLUMN public.clients.firm_type IS 'Niche set on Form 4: ria, hybrid, advisor (financial advisor), insurance.';