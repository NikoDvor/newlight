-- Dec 23 2026 (Niko): recruiter connections and add-ons set in Activation Meeting (4), one row per recruiter account.
-- Read by the app (dialer, calendar dialing-day toggles, weekly report) and by the Claude lead pull, which checks
-- dialing_days first. No secrets here: an ATS API key goes into Supabase secrets, never this table. Idempotent.
CREATE TABLE IF NOT EXISTS public.firm_recruiter_settings (
  client_id uuid PRIMARY KEY REFERENCES public.clients(id) ON DELETE CASCADE,
  ats text,                                   -- e.g. Loxo
  ats_history_import boolean NOT NULL DEFAULT true,   -- bring over all ATS history once
  push_calls_to_ats boolean NOT NULL DEFAULT true,    -- new calls/notes go back to the ATS
  lead_source text NOT NULL DEFAULT 'claude_advizorpro', -- signal leads come through the account's own Claude + AdvizorPro connector
  claude_pull_enabled boolean NOT NULL DEFAULT false,
  dialing_days smallint[] NOT NULL DEFAULT '{1,2,3,4,5}',  -- 0 = Sunday … 6 = Saturday; weekdays on by default
  daily_min integer NOT NULL DEFAULT 250,
  daily_max integer NOT NULL DEFAULT 350,
  firm_share integer NOT NULL DEFAULT 150,
  candidate_share integer NOT NULL DEFAULT 100,
  linkedin_url text,
  data_provider_ack_at timestamptz,           -- firm confirmed its data-provider terms allow this use
  recording_announcement_ok boolean NOT NULL DEFAULT false,
  addons jsonb NOT NULL DEFAULT '{}'::jsonb,  -- { signal_leads, in_app_calling, ats_sync, signing_billing, weekly_report }
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT firm_recruiter_load CHECK (daily_min >= 0 AND daily_max >= daily_min AND firm_share >= 0 AND candidate_share >= 0)
);
ALTER TABLE public.firm_recruiter_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "firm access" ON public.firm_recruiter_settings;
CREATE POLICY "firm access" ON public.firm_recruiter_settings FOR ALL
  USING ((SELECT private.firm_all_access()) OR client_id = ANY ((SELECT private.firm_access_ids())::uuid[]))
  WITH CHECK ((NOT private.is_salesman((SELECT auth.uid()))) AND (private.is_admin_or_operator((SELECT auth.uid())) OR private.firm_can_manage_team((SELECT auth.uid()), client_id)));
GRANT SELECT, INSERT, UPDATE ON public.firm_recruiter_settings TO authenticated;
