// White label (Dec 26 2026, Niko): where the firm's team signs in and installs the app, and (optional) the firm's own
// app address. Shown on Settings → Branding inside a firm account. The domain is also added once in Lovable's
// domain settings and the firm points a CNAME at the app (same as client websites).
import { useEffect, useState } from "react";
import { Copy, Globe, Smartphone, LogIn } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getAccountScope } from "@/lib/accountScope";
import { bareDomain } from "@/lib/siteHost";
import { appDomainOk } from "@/lib/firmBrand";

const db = supabase as any;

function Row({ icon: I, label, url }: { icon: any; label: string; url: string }) {
  const copy = () => { navigator.clipboard.writeText(url).then(() => toast.success("Link copied")); };
  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
      <I className="h-4 w-4 shrink-0 text-white/40" />
      <div className="min-w-0 flex-1"><p className="text-[11px] text-white/45">{label}</p><p className="truncate text-xs text-white/85">{url}</p></div>
      <button onClick={copy} className="rounded p-1.5 text-white/50 hover:bg-white/10" aria-label={`Copy ${label}`}><Copy className="h-3.5 w-3.5" /></button>
    </div>
  );
}

export function FirmAppAccess() {
  const scope = getAccountScope();
  const { isAdmin } = useWorkspace();
  const [slug, setSlug] = useState<string | null>(null);
  const [domain, setDomain] = useState("");
  const [saved, setSaved] = useState("");
  useEffect(() => {
    if (!scope) return;
    db.rpc("get_public_firm_login", { _slug_or_domain: scope.clientId }).then(({ data }: any) => {
      setSlug(data?.slug || scope.clientId); setDomain(data?.domain || ""); setSaved(data?.domain || "");
    });
  }, [scope?.clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!scope) return null;
  const origin = saved ? `https://${saved}` : window.location.origin;
  const login = saved ? origin : `${origin}/login/${encodeURIComponent(slug || "")}`;
  const install = `${origin}/app/${encodeURIComponent(slug || "")}`;
  const save = async () => {
    const d = bareDomain(domain);
    if (d && !appDomainOk(d)) { toast.error("Enter a domain like app.yourfirm.com"); return; }
    const { data: row } = await db.from("client_branding").select("id").eq("client_id", scope.clientId).maybeSingle();
    const { error } = row ? await db.from("client_branding").update({ app_domain: d || null }).eq("id", row.id)
      : await db.from("client_branding").insert({ client_id: scope.clientId, app_domain: d || null });
    if (error) { toast.error(/app_domain|duplicate/.test(error.message) ? "That address is already used by another account." : error.message); return; }
    setSaved(d); toast.success(d ? "Saved. Finish the DNS steps below." : "Removed");
  };
  return (
    <div className="space-y-3 rounded-xl border border-white/10 p-4" style={{ background: "hsla(218,42%,10%,.6)" }}>
      <div><p className="text-sm font-semibold text-white">Team sign-in & app</p>
        <p className="text-xs text-white/50">Your team signs in on your own page, with your logo and colors. The installed app uses your logo and app name from below.</p></div>
      <Row icon={LogIn} label="Your team's sign-in page" url={login} />
      <Row icon={Smartphone} label="Install the app (phone or desktop)" url={install} />
      {isAdmin && (
        <div className="space-y-2 border-t border-white/10 pt-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-white/80"><Globe className="h-3.5 w-3.5" /> Their own app address (optional, staff only)</p>
          <div className="flex gap-2">
            <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="app.yourfirm.com" className="h-9 flex-1 rounded-md border border-white/10 bg-white/[0.05] px-3 text-sm text-white outline-none" />
            <button onClick={save} className="rounded-md bg-[hsl(211,96%,56%)] px-3 text-xs font-semibold text-white">Save</button>
          </div>
          {saved && <ol className="list-decimal space-y-0.5 pl-4 text-[11px] text-white/55">
            <li>The firm adds a DNS record for <span className="text-white/80">{saved}</span> pointing at the app (the record Lovable shows).</li>
            <li>Add <span className="text-white/80">{saved}</span> once in Lovable → Project settings → Domains.</li>
            <li>When it's live, https://{saved} opens their sign-in page and app.</li>
          </ol>}
        </div>
      )}
    </div>
  );
}
