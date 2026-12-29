// Dec 28 2026 (Niko): one link to send — the sign-in page is also the firm's landing page with "Get the app" — and a
// "Request a change" form (typed branding requests → support_requests, src/lib/brandRequests.ts).
// White label (Dec 26 2026, Niko): where the firm's team signs in and installs the app, and (optional) the firm's own
// app address. Shown on Settings → Branding inside a firm account. The domain is also added once in Lovable's
// domain settings and the firm points a CNAME at the app (same as client websites).
import { useEffect, useState } from "react";
import { Copy, Globe, LogIn, Paintbrush, Send } from "lucide-react";
import { BRAND_REQUEST_TYPES, brandRequestMessage, type BrandRequestKey } from "@/lib/brandRequests";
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
      <div><p className="text-sm font-semibold text-white">Your team app</p>
        <p className="text-xs text-white/50">One link for your team: it opens your own page, with your logo and colors, where they sign in or add the app to their phone or computer. Text it, email it, or put it behind a "Team login" or "Get our app" button on your website.</p></div>
      <Row icon={LogIn} label="Your team app link (sign in + get the app)" url={login} />
      <BrandRequest clientId={scope.clientId} />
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

// Request a branding change (Dec 28 2026, Niko): the firm says what it wants; NewLight applies it by hand.
function BrandRequest({ clientId }: { clientId: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<BrandRequestKey>("landing");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const t = BRAND_REQUEST_TYPES.find((x) => x.key === kind)!;
  const send = async () => {
    if (text.trim().length < 3) { toast.error("Say what you'd like changed"); return; }
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("support_requests").insert({ client_id: clientId, kind: "request", message: brandRequestMessage(kind, text),
      email: u.user?.email || null, name: (u.user?.user_metadata as any)?.full_name || null, page_url: "/firm/branding" });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setText(""); setOpen(false); toast.success("Sent — we'll make the change and let you know.");
  };
  if (!open) return (
    <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/10"><Paintbrush className="h-3.5 w-3.5" /> Request a branding change</button>
  );
  return (
    <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
      <p className="text-xs font-semibold text-white/85">Request a branding change</p>
      <div className="flex flex-wrap gap-1.5">
        {BRAND_REQUEST_TYPES.map((x) => (
          <button key={x.key} type="button" onClick={() => setKind(x.key)} className={`rounded-full px-2.5 py-1 text-[11px] ${kind === x.key ? "bg-[hsl(211,96%,56%)] text-white" : "bg-white/[0.06] text-white/70 hover:bg-white/10"}`}>{x.label}</button>
        ))}
      </div>
      <textarea rows={3} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={t.hint} className="w-full rounded-md border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none" />
      {kind === "landing" && <p className="text-[11px] text-white/45">Your sign-in page is public, so we keep its words factual: no performance claims, testimonials or "best" language.</p>}
      <div className="flex gap-2">
        <button disabled={busy} onClick={send} className="inline-flex items-center gap-1.5 rounded-md bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><Send className="h-3.5 w-3.5" /> {busy ? "Sending…" : "Send request"}</button>
        <button onClick={() => setOpen(false)} className="text-xs text-white/50">Cancel</button>
      </div>
    </div>
  );
}
