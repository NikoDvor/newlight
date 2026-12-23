-- Dec 23 2026 (Niko): the public booking page (/meet/<slug>) is white-label: "<Company> · <Owner>'s calendar" in the
-- firm's colors, logo, headshot, credentials line and "what to expect" bullets, no "Powered by NewLight".
-- Read through get_public_firm_branding (only what the page shows). Idempotent.
ALTER TABLE public.client_branding ADD COLUMN IF NOT EXISTS calendar_headshot_url text;
ALTER TABLE public.client_branding ADD COLUMN IF NOT EXISTS calendar_credentials text;
ALTER TABLE public.client_branding ADD COLUMN IF NOT EXISTS calendar_bullets text;   -- one "what to expect" line per row

CREATE OR REPLACE FUNCTION public.get_public_firm_branding(_slug_or_id text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT jsonb_build_object(
    'firm_name', coalesce(nullif(b.company_name, ''), k.business_name),
    'owner_name', coalesce(nullif(k.owner_name, ''), (SELECT e.full_name FROM firm_employee_profiles e WHERE e.user_id = c.user_id LIMIT 1)),
    'title', nullif(b.calendar_title, ''), 'subtitle', nullif(b.calendar_subtitle, ''),
    'logo', coalesce(nullif(b.calendar_logo_url, ''), nullif(b.logo_url, '')), 'favicon', coalesce(nullif(b.favicon_url, ''), nullif(b.app_icon_url, '')),
    'color', coalesce(nullif(b.calendar_primary_color, ''), nullif(b.primary_color, '')), 'accent', nullif(b.secondary_color, ''),
    'headshot', nullif(b.calendar_headshot_url, ''), 'credentials', nullif(b.calendar_credentials, ''), 'bullets', nullif(b.calendar_bullets, ''),
    'confirmation', nullif(b.calendar_confirmation_message, ''))
  FROM firm_bdr_calendars c JOIN clients k ON k.id = c.client_id
  LEFT JOIN client_branding b ON b.client_id = c.client_id
  WHERE coalesce(c.booking_active, true) AND coalesce(c.is_template, false) = false
    AND (lower(c.booking_slug) = lower(trim(_slug_or_id)) OR c.id::text = trim(_slug_or_id))
  LIMIT 1
$$;
GRANT EXECUTE ON FUNCTION public.get_public_firm_branding(text) TO anon, authenticated;
