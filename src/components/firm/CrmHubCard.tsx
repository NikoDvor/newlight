// Connected CRMs (Dec 23 2026, Niko): HubSpot, Pipedrive, any CRM by webhook (Zapier / Make), and sending to Wealthbox.
// Your book here stays the master copy; NewLight keeps the links between records and the log. Edge function: crm-hub.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PROVIDER_INFO, type Provider } from "../../../supabase/functions/_shared/crmHub";

const db = supabase as any;
const inp = "min-w-[220px] flex-1 rounded-md border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-white placeholder:text-white/35";
async function hub(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("crm-hub", { body });
  if (error) { let m = error.message; try { const j = await (error as any).context?.json?.(); if (j?.error) m = j.error; } catch { /* plain */ } throw new Error(m); }
  return data;
}
interface St { provider: Provider; account_label: string | null; last_sync_at: string | null; last_status: string | null; push: boolean; pull: boolean; linked: number; waiting: number; problems: { at: string; action: string; detail: string }[] }

export function CrmHubCard({ firmId }: { firmId: string }) {
  const [st, setSt] = useState<St[]>([]);
  const [open, setOpen] = useState<Provider | null>(null);
  const [token, setToken] = useState(""); const [domain, setDomain] = useState(""); const [url, setUrl] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => db.rpc("firm_crm_hub_status", { p_client_id: firmId }).then(({ data }: any) => setSt(data || [])), [firmId]);
  useEffect(() => { load(); }, [load]);
  const go = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try { const d = await hub({ client_id: firmId, ...body }); toast.success(ok); if (d?.signing_secret) setSecret(d.signing_secret); setToken(""); setOpen(null); await load(); return d; }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const byP = (p: Provider) => st.find((x) => x.provider === p);
  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-[hsla(218,42%,9%,.9)] p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-white/60">Connected CRMs · two-way</p>
      <p className="mt-1 text-sm text-white/65">Your book here stays the main copy. New and changed clients, and leads that book, win or are lost, are sent to each connected CRM every 15 minutes; HubSpot and Pipedrive records are read back hourly.</p>
      {secret && <div className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-400/5 p-2 text-[12px] text-emerald-100">Signing secret (shown once — your receiver can check the X-NewLight-Signature header with it): <span className="font-mono break-all">{secret}</span> <button className="ml-2 underline" onClick={() => setSecret(null)}>Done</button></div>}
      <div className="mt-3 divide-y divide-white/5">
        {(["hubspot", "pipedrive", "wealthbox", "webhook"] as Provider[]).map((p) => {
          const s = byP(p); const info = PROVIDER_INFO[p];
          return (
            <div key={p} className="py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm text-white">{info.label}{s ? <span className="ml-2 rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[10px] text-emerald-300">connected</span> : null}</p>
                  {s && <p className="text-[11px] text-white/45">{s.account_label}{s.linked ? ` · ${s.linked} linked` : ""}{s.waiting ? ` · ${s.waiting} waiting` : ""}{s.last_sync_at ? ` · read ${new Date(s.last_sync_at).toLocaleString()}` : ""}{s.last_status && s.last_status !== "ok" ? ` · ${s.last_status}` : ""}</p>}
                  {s?.problems?.length ? <p className="text-[11px] text-amber-300">{s.problems[0].action}: {s.problems[0].detail}</p> : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {s ? <>
                    <label className="flex items-center gap-1 text-[11px] text-white/70"><input type="checkbox" checked={s.push} onChange={(e) => go({ action: "settings", provider: p, push: e.target.checked }, "Saved")} /> Send changes</label>
                    {info.pull && <label className="flex items-center gap-1 text-[11px] text-white/70"><input type="checkbox" checked={s.pull} onChange={(e) => go({ action: "settings", provider: p, pull: e.target.checked }, "Saved")} /> Read back</label>}
                    <button disabled={busy} onClick={() => go({ action: "sync", provider: p, full: true }, "Sync started")} className="rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80">Sync everything now</button>
                    {p !== "wealthbox" && <button disabled={busy} onClick={() => window.confirm(`Disconnect ${info.label}?`) && go({ action: "disconnect", provider: p }, "Disconnected")} className="rounded-md px-2 py-1 text-[11px] text-white/50 underline">Disconnect</button>}
                  </> : p === "wealthbox" ? <span className="text-[11px] text-white/45">Connect Wealthbox above; sending turns on with it.</span>
                    : <button onClick={() => setOpen(open === p ? null : p)} className="rounded-md bg-[hsl(211,96%,56%)] px-2.5 py-1 text-[11px] font-semibold text-white">Connect</button>}
                </div>
              </div>
              {open === p && !s && (
                <div className="mt-2 space-y-2">
                  <p className="text-[11px] text-white/50">{info.tokenHelp}</p>
                  <div className="flex flex-wrap gap-2">
                    {p === "webhook" ? <input className={inp} placeholder="https://hooks.zapier.com/…" value={url} onChange={(e) => setUrl(e.target.value)} />
                      : <input className={inp} type="password" autoComplete="off" placeholder={`${info.label} token`} value={token} onChange={(e) => setToken(e.target.value)} />}
                    {p === "pipedrive" && <input className={inp} placeholder="Company name (yourco.pipedrive.com)" value={domain} onChange={(e) => setDomain(e.target.value)} />}
                    <button disabled={busy} onClick={() => go({ action: "connect", provider: p, token, company_domain: domain, url }, `${info.label} connected`)} className="rounded-md bg-[hsl(211,96%,56%)] px-3 py-2 text-xs font-semibold text-white">Connect</button>
                  </div>
                  <p className="text-[11px] text-white/40">The token is checked once, then kept on NewLight's servers only — nobody can see it in the app.</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-white/35">Redtail, Salesforce and others: use "Any other CRM" with Zapier or Make today. Redtail's direct link comes once NewLight's partner key is approved.</p>
    </div>
  );
}
