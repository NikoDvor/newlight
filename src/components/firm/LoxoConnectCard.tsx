// Dec 29 2026 (Niko): connect the firm's Loxo from Form 4 so "Already in Loxo" works on the Dialer automatically.
// The API key is typed here and sent straight to firm-crm-connect, which checks it with Loxo and keeps it service-role
// only. It is never saved in the Form 4 draft or shown again. Names refresh nightly (firm-crm-feed-sync).
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Status { provider: string; account_label: string | null; last_sync_at: string | null; last_status: string | null; last_counts: Record<string, number> | null }

export function LoxoConnectCard({ clientId, inputCls }: { clientId: string; inputCls: string }) {
  const [st, setSt] = useState<Status | null>(null);
  const [slug, setSlug] = useState(""); const [key, setKey] = useState(""); const [domain, setDomain] = useState("app.loxo.co");
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const { data } = await (supabase as any).rpc("firm_crm_connection_status", { p_client_id: clientId });
    setSt(((data || []) as Status[]).find((r) => r.provider === "loxo") || null);
  };
  useEffect(() => { if (clientId) load(); }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  const call = async (action: string, extra: Record<string, string> = {}) => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("firm-crm-connect", { body: { client_id: clientId, provider: "loxo", action, ...extra } });
    setBusy(false);
    const msg = (data as any)?.error || error?.message;
    if (msg) { toast.error(msg); return; }
    setKey("");
    const c = (data as any)?.first_sync?.counts || (data as any)?.counts;
    toast.success(action === "disconnect" ? "Loxo disconnected" : `Loxo ${action === "connect" ? "connected" : "synced"}${c ? `: ${c.people || 0} people, ${c.companies || 0} companies` : ""}`);
    load();
  };
  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">Connect Loxo (for "Already in Loxo" on the Dialer)</p>
      {st ? (
        <div className="mt-2 text-[12px] text-white/75">
          <p>✓ Connected · {st.account_label}</p>
          <p className="text-white/50">{st.last_sync_at ? `Last sync ${new Date(st.last_sync_at).toLocaleString()} · ${st.last_counts?.people ?? 0} people, ${st.last_counts?.companies ?? 0} companies · ${st.last_status}` : "Not synced yet"}. Refreshes every night.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={busy} onClick={() => call("sync")} className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/85">Sync now</button>
            <button type="button" disabled={busy} onClick={() => call("disconnect")} className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/60">Disconnect</button>
          </div>
        </div>
      ) : (
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <input className={`rounded-md border px-3 py-2 text-sm ${inputCls}`} placeholder="Agency slug (from Loxo)" value={slug} onChange={(e) => setSlug(e.target.value)} />
          <input className={`rounded-md border px-3 py-2 text-sm ${inputCls}`} type="password" autoComplete="off" placeholder="Loxo API key (not saved here)" value={key} onChange={(e) => setKey(e.target.value)} />
          <input className={`rounded-md border px-3 py-2 text-sm ${inputCls}`} placeholder="Domain" value={domain} onChange={(e) => setDomain(e.target.value)} />
          <p className="text-[11px] text-white/45 sm:col-span-2">Loxo → Settings → API Keys (an account admin; Loxo Support turns it on). The key goes straight to secure storage and is never shown again. Only names, emails and phones are copied, to flag leads already in Loxo.</p>
          <button type="button" disabled={busy || !slug.trim() || key.trim().length < 10} onClick={() => call("connect", { agency_slug: slug.trim(), token: key.trim(), domain: domain.trim() || "app.loxo.co" })}
            className="rounded-lg bg-[hsl(211,96%,56%)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Checking…" : "Connect Loxo"}</button>
        </div>
      )}
    </div>
  );
}
