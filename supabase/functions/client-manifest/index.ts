import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.1";
import { NEWLIGHT_SCOPE_FILTER } from "../_shared/newlight-scope.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DEFAULT_ICON = "/pwa-512x512.png";
const DEFAULT_COLOR = "#FFFFFF";
const ADMIN_OPS_CLIENT_ID = "00000000-0000-0000-0000-0000000000ff";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });

const cleanName = (value: unknown, fallback: string) => {
  const name = typeof value === "string" ? value.trim() : "";
  return name ? name.slice(0, 80) : fallback;
};

const cleanIcon = (value: unknown) => {
  const icon = typeof value === "string" ? value.trim() : "";
  if (!icon) return DEFAULT_ICON;
  if (icon.startsWith("https://") || icon.startsWith("/")) return icon;
  return DEFAULT_ICON;
};

const iconMime = (url: string) => {
  const lower = url.split("?")[0].toLowerCase();
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
};

const cleanColor = (value: unknown) => {
  const color = typeof value === "string" ? value.trim() : "";
  return /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_COLOR;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const url = new URL(req.url);
  const clientId = url.searchParams.get("client_id")?.trim() ?? "";

  const isAdminOps = clientId === ADMIN_OPS_CLIENT_ID;
  if (!isAdminOps && !UUID_RE.test(clientId)) {
    return json({ error: "Valid client_id is required" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    console.error("client-manifest missing backend configuration", {
      hasSupabaseUrl: Boolean(supabaseUrl),
      hasServiceRoleKey: Boolean(serviceRoleKey),
    });
    return json({ error: "Manifest service is not configured" }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: client, error: clientError } = await adminClient
    .from("clients")
    .select("business_name, workspace_slug, firm_type")
    .eq("id", clientId)
    .maybeSingle();

  if (clientError) {
    console.error("client-manifest client lookup failed", { clientId, message: clientError.message });
    return json({ error: "Could not load workspace manifest" }, 500);
  }

  // Admin Ops has no clients row — fall back to a synthetic "NewLight" record
  // so the admin portal still gets its own brandable manifest.
  const resolvedClient = client ?? (isAdminOps
    ? { business_name: "NewLight", workspace_slug: null as string | null }
    : null);

  if (!resolvedClient) return json({ error: "Workspace not found" }, 404);

  const { data: branding, error: brandingError } = await adminClient
    .from("client_branding")
    .select("company_name, app_display_name, logo_url, app_icon_url, pwa_icon_url, primary_color")
    .or(isAdminOps ? NEWLIGHT_SCOPE_FILTER : `client_id.eq.${clientId}`)
    .order("client_id", { ascending: true, nullsFirst: true })
    .limit(1)
    .maybeSingle();

  if (brandingError) {
    console.error("client-manifest branding lookup failed", { clientId, message: brandingError.message });
    return json({ error: "Could not load workspace branding" }, 500);
  }

  const appName = cleanName(
    branding?.company_name,
    cleanName(branding?.app_display_name, cleanName(resolvedClient.business_name, "NewLight")),
  );
  const iconUrl = cleanIcon(branding?.pwa_icon_url || branding?.app_icon_url || branding?.logo_url);
  const themeColor = cleanColor(branding?.primary_color);
  // Dec 26 2026 (white label): a firm's installed app opens the firm's own sign-in page.
  const isFirm = !!(resolvedClient as any).firm_type && (resolvedClient as any).firm_type !== "agency";
  const startUrl = resolvedClient.workspace_slug ? (isFirm ? `/login/${resolvedClient.workspace_slug}` : `/w/${resolvedClient.workspace_slug}`) : "/";

  const mime = iconMime(iconUrl);
  const isSvg = mime === "image/svg+xml";
  const icons = isSvg
    ? [
        { src: iconUrl, sizes: "any", type: mime, purpose: "any" },
        { src: iconUrl, sizes: "any", type: mime, purpose: "maskable" },
      ]
    : [
        { src: iconUrl, sizes: "192x192", type: mime },
        { src: iconUrl, sizes: "512x512", type: mime },
        { src: iconUrl, sizes: "512x512", type: mime, purpose: "any maskable" },
      ];

  return json({
    name: appName,
    short_name: appName.slice(0, 12),
    description: `${appName} workspace`,
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#FFFFFF",
    theme_color: themeColor,
    icons,
  });
});
