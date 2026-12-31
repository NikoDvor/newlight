-- Placements on the booking page (Dec 31 2026, Niko): the owner enters how many placements he has made once (his to-do);
-- the booking page's credentials line then shows "<n>+ placements", and every placement logged in the app afterwards
-- (firm_holdings kind 'placement', not fell through) adds to it automatically.
CREATE OR REPLACE FUNCTION private.firm_placements_line(p_client_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s jsonb; base int; since timestamptz; n int; line text; part text;
BEGIN
  SELECT addons->'placements' INTO s FROM firm_recruiter_settings WHERE client_id = p_client_id;
  IF s IS NULL OR s->>'base' IS NULL THEN RETURN; END IF;
  base := (s->>'base')::int; since := (s->>'at')::timestamptz;
  SELECT base + count(*) INTO n FROM firm_holdings
   WHERE client_id = p_client_id AND kind = 'placement' AND coalesce(status, '') <> 'fell_off' AND created_at > since;
  part := to_char(n, 'FM999,999,990') || '+ placements';
  SELECT calendar_credentials INTO line FROM client_branding WHERE client_id = p_client_id;
  IF line IS NULL OR btrim(line) = '' THEN line := part;
  ELSIF line ~* '[0-9][0-9,]*\+?\s*placements?' THEN line := regexp_replace(line, '[0-9][0-9,]*\+?\s*placements?', part, 'i');
  ELSE line := line || ' · ' || part; END IF;
  UPDATE client_branding SET calendar_credentials = line WHERE client_id = p_client_id;
  IF NOT FOUND THEN INSERT INTO client_branding (client_id, calendar_credentials) VALUES (p_client_id, line); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.firm_set_placements(p_client_id uuid, p_count int)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE line text;
BEGIN
  IF NOT (private.firm_all_access() OR private.firm_manager(auth.uid(), p_client_id)) THEN
    RAISE EXCEPTION 'Only the owner or a manager can change this';
  END IF;
  IF p_count IS NULL OR p_count < 0 OR p_count > 1000000 THEN RAISE EXCEPTION 'Enter a number of placements'; END IF;
  INSERT INTO firm_recruiter_settings (client_id, addons, updated_by, updated_at)
  VALUES (p_client_id, jsonb_build_object('placements', jsonb_build_object('base', p_count, 'at', now())), auth.uid(), now())
  ON CONFLICT (client_id) DO UPDATE SET addons = coalesce(firm_recruiter_settings.addons, '{}'::jsonb) || jsonb_build_object('placements', jsonb_build_object('base', p_count, 'at', now())),
    updated_by = auth.uid(), updated_at = now();
  PERFORM private.firm_placements_line(p_client_id);
  -- tick the firm team's "how many placements" to-do
  UPDATE nl_todos t SET done_at = now() WHERE t.notes = 'guide:placements' AND t.done_at IS NULL
    AND t.user_id IN (SELECT user_id FROM firm_team_members WHERE client_id = p_client_id AND user_id IS NOT NULL);
  SELECT calendar_credentials INTO line FROM client_branding WHERE client_id = p_client_id;
  RETURN jsonb_build_object('line', line);
END $$;
GRANT EXECUTE ON FUNCTION public.firm_set_placements(uuid, int) TO authenticated;

CREATE OR REPLACE FUNCTION private.firm_placements_changed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF coalesce(NEW.kind, OLD.kind) = 'placement' THEN PERFORM private.firm_placements_line(coalesce(NEW.client_id, OLD.client_id)); END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS zz_firm_placements_line ON public.firm_holdings;
CREATE TRIGGER zz_firm_placements_line AFTER INSERT OR UPDATE OF status, kind OR DELETE ON public.firm_holdings
  FOR EACH ROW EXECUTE FUNCTION private.firm_placements_changed();
