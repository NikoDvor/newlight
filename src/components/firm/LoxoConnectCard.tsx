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
  // Dec 31 2026 (Niko): the app → Loxo direction (crm-hub). Add-only: new people/companies and activities, never edits.
  const [send, setSend] = useState<{ push: boolean; waiting: number; recent: { action: string; ok: boolean; detail: string | null; created_at: string }[] } | null>(null);
  const loadSend = async () => { const { data } = await supabase.functions.invoke("crm-hub", { body: { client_id: clientId, provider: "loxo", action: "status" } }); if ((data as any)?.ok) setSend(data as any); };
  const setPush = async (on: boolean) => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("crm-hub", { body: { client_id: clientId, provider: "loxo", action: "settings", push: on } });
    setBusy(false);
    if ((data as any)?.error || error) { toast.error((data as any)?.error || error?.message); return; }
    toast.success(on ? "The app now sends its changes to Loxo" : "Sending to Loxo is off"); loadSend();
  };
  const load = async () => {
    const { data } = await (supabase as any).rpc("firm_crm_connection_status", { p_client_id: clientId });
    setSt(((data || []) as Status[]).find((r) => r.provider === "loxo") || null);
  };
  useEffect(() => { if (clientId) { load(); loadSend(); } }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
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
          {send && (
            <div className="mt-3 rounded-lg border border-white/10 p-2.5">
              <label className="flex items-center gap-2 text-[12px] text-white/85"><input type="checkbox" checked={send.push} disabled={busy} onChange={(e) => setPush(e.target.checked)} /> Send the app's changes to Loxo</label>
              <p className="mt-1 text-[11px] text-white/45">When a lead books a meeting, is won or is lost, the app files the person (and the hiring firm) in Loxo if they aren't there yet and logs what happened as a Loxo activity. Calls you log on those leads are added too. It only adds; it never changes or deletes anything in Loxo. Sends every 15 minutes.</p>
              {send.push && <p className="mt-1 text-[11px] text-white/45">{send.waiting} waiting to send.{send.recent[0] ? ` Last: ${send.recent[0].action} · ${send.recent[0].ok ? "sent" : `failed (${send.recent[0].detail || "error"})`} · ${new Date(send.recent[0].created_at).toLocaleString()}` : ""}</p>}
            </div>
          )}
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
