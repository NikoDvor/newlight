// Activation Meeting (4) → Brand (Dec 26 2026, white label): a live preview of the firm's own sign-in page, checks on
// the logo link, colors and app address, and the links to hand the firm once the account exists.
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { appDomainOk, safeHex } from "@/lib/firmBrand";
import { bareDomain } from "@/lib/siteHost";

/** "#0B3D91, #F2A900" → ["#0B3D91", "#F2A900"] (valid hex only). */
export const brandColorList = (t: string) => (String(t || "").match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi) || []).slice(0, 2);

/** What's wrong with the Brand box (empty = good). Pure; tested in src/test/firmBrand.test.ts. */
export function brandProblems(s: { logo_url: string; brand_colors: string; app_domain: string }): string[] {
  const out: string[] = [];
  const logo = s.logo_url.trim();
  if (!logo) out.push("No logo yet: their name shows in its place.");
  else if (!/^https:\/\/[^\s"'<>]+$/i.test(logo)) out.push("Logo link must start with https:// or it won't show.");
  if (s.brand_colors.trim() && !brandColorList(s.brand_colors).length) out.push("Colors must be hex codes like #0B3D91.");
  const d = bareDomain(s.app_domain || "");
  if (d && !appDomainOk(d)) out.push("App address must look like app.theirfirm.com.");
  return out;
}

type S = { business_name: string; logo_url: string; brand_colors: string; app_name: string; login_text: string; app_domain: string };

export function BrandPreview({ s, clientId }: { s: S; clientId: string | null }) {
  const [logoOk, setLogoOk] = useState<boolean | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const logo = s.logo_url.trim();
  const https = /^https:\/\/[^\s"'<>]+$/i.test(logo);
  useEffect(() => { setLogoOk(null); }, [logo]);
  useEffect(() => {
    if (!clientId) return;
    (supabase as any).from("clients").select("workspace_slug").eq("id", clientId).maybeSingle().then(({ data }: any) => setSlug(data?.workspace_slug || null));
  }, [clientId]);
  const [main] = brandColorList(s.brand_colors);
  const color = safeHex(main);
  const name = s.business_name || "Their firm";
  const problems = brandProblems(s);
  if (https && logoOk === false) problems.unshift("The logo link doesn't open as an image. Use a direct link to the image file.");
  const domain = bareDomain(s.app_domain || "");
  const origin = domain && appDomainOk(domain) ? `https://${domain}` : window.location.origin;
  const links = slug ? [
    { label: "Their team's sign-in page", url: domain && appDomainOk(domain) ? origin : `${origin}/login/${slug}` },
    { label: "Install the app", url: `${origin}/app/${slug}` },
  ] : [];
  const copy = (u: string) => navigator.clipboard.writeText(u).then(() => toast.success("Link copied"));

  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-[220px_1fr]">
      <div className="rounded-xl border border-white/10 p-4 text-center" style={{ background: `radial-gradient(ellipse at top, ${color}33, #0b1220 70%)` }}>
        <p className="mb-2 text-[9px] uppercase tracking-wider text-white/30">Their sign-in page</p>
        {https && logoOk !== false
          ? <img src={logo} alt={name} onLoad={() => setLogoOk(true)} onError={() => setLogoOk(false)} className="mx-auto mb-2 max-h-10 max-w-[160px] object-contain" />
          : <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-lg text-sm font-bold text-white" style={{ background: color }}>{name.slice(0, 1)}</div>}
        <p className="text-xs font-semibold text-white">{name}</p>
        <p className="text-[10px] text-white/45">{s.login_text.trim() || "Sign in to your team account"}</p>
        <div className="mx-auto mt-3 h-6 w-full rounded bg-white/5" /><div className="mx-auto mt-1.5 h-6 w-full rounded bg-white/5" />
        <div className="mx-auto mt-2 flex h-6 w-full items-center justify-center rounded text-[10px] font-semibold text-white" style={{ background: color }}>Sign in</div>
        <p className="mt-2 text-[9px] text-white/35">App icon name: {(s.app_name.trim() || name).slice(0, 12)}</p>
      </div>
      <div className="space-y-2 text-[11px]">
        {problems.length
          ? problems.map((p) => <p key={p} className="flex gap-1.5 text-amber-200/90"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{p}</p>)
          : <p className="flex gap-1.5 text-emerald-300"><CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />Brand is ready: no NewLight name anywhere they look.</p>}
        {domain && appDomainOk(domain) && <p className="text-white/50">App address: they add a DNS record for {domain}; NewLight adds it once in Lovable → Domains. Until then use the sign-in link below.</p>}
        {links.length ? links.map((l) => (
          <div key={l.label} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5">
            <div className="min-w-0 flex-1"><p className="text-white/45">{l.label}</p><p className="truncate text-white/85">{l.url}</p></div>
            <button type="button" onClick={() => copy(l.url)} className="rounded p-1 text-white/50 hover:bg-white/10" aria-label={`Copy ${l.label}`}><Copy className="h-3.5 w-3.5" /></button>
          </div>
        )) : <p className="text-white/40">Their sign-in and install links appear here once the account is saved.</p>}
      </div>
    </div>
  );
}
