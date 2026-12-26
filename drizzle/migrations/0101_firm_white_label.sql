-- White label (Dec 26 2026, Niko: NewLight's name disappears for every firm). Idempotent.
-- The firm's own sign-in page (/login/<workspace slug> or the firm's own app domain) reads only what the page shows.
ALTER TABLE public.client_branding ADD COLUMN IF NOT EXISTS app_domain text;   -- e.g. app.cedarwealth.com
CREATE UNIQUE INDEX IF NOT EXISTS client_branding_app_domain_key ON public.client_branding (lower(app_domain)) WHERE app_domain IS NOT NULL AND app_domain <> '';

CREATE OR REPLACE FUNCTION public.get_public_firm_login(_slug_or_domain text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH q AS (SELECT lower(regexp_replace(regexp_replace(trim(coalesce(_slug_or_domain, '')), '^https?://', ''), '^www\.', '')) AS v)
  SELECT jsonb_build_object(
    'firm_id', c.id, 'slug', c.workspace_slug,
    'name', coalesce(nullif(b.company_name, ''), c.business_name),
    'logo', coalesce(nullif(b.dashboard_logo_url, ''), nullif(b.logo_url, '')),
    'icon', coalesce(nullif(b.pwa_icon_url, ''), nullif(b.app_icon_url, ''), nullif(b.favicon_url, ''), nullif(b.logo_url, '')),
    'color', nullif(b.primary_color, ''), 'accent', nullif(b.secondary_color, ''),
    'login_text', nullif(b.login_branding_text, ''), 'app_name', nullif(b.app_display_name, ''),
    'domain', nullif(b.app_domain, ''))
  FROM clients c CROSS JOIN q
  LEFT JOIN client_branding b ON b.client_id = c.id
  WHERE c.firm_type IS NOT NULL AND c.firm_type <> 'agency' AND q.v <> ''
    AND (lower(c.workspace_slug) = q.v OR c.id::text = q.v
         OR lower(regexp_replace(coalesce(b.app_domain, ''), '^www\.', '')) = q.v)
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.get_public_firm_login(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_public_firm_login(text) TO anon, authenticated, service_role;
