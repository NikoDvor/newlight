// Ad spend by campaign for any month, quarter or year (Dec 26 2026, Niko). On AI Growth Advisor → Results (every client,
// or one) and in Client Overview (one client). Reads ad_performance_records + ad_campaigns; a connected Google / Meta
// account (ad_account_connections) shows "Live", and its synced days replace typed ones (src/lib/adSpend.ts).
// NewLight staff type spend for campaigns that aren't connected yet.
import { useEffect, useMemo, useState } from "react";
import { DollarSign, Plus, Radio } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { periodLabel, spendTable, usd0, type Campaign, type Period, type SpendRow } from "@/lib/adSpend";

const db = supabase as any;
const card = "rounded-2xl border border-white/10 bg-white/[0.02]";
const input = "rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none";

export function AdSpendPanel({ clients, fixedClientId, canEdit = true }: { clients?: { id: string; name: string }[]; fixedClientId?: string; canEdit?: boolean }) {
  const [clientId, setClientId] = useState(fixedClientId || "");
  const [period, setPeriod] = useState<Period>("month");
  const [year, setYear] = useState(new Date().getFullYear());
  const [rows, setRows] = useState<SpendRow[] | null>(null);
  const [camps, setCamps] = useState<Campaign[]>([]);
  const [conns, setConns] = useState<{ client_id: string; platform: string; status: string; last_synced_at: string | null }[]>([]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ client: fixedClientId || "", campaign: "", newName: "", platform: "google", from: "", to: "", amount: "", leads: "" });
  const cid = fixedClientId || clientId;

  const load = async () => {
    const from = period === "year" ? `${year - 2}-01-01` : `${year}-01-01`, to = `${year}-12-31`;
    let q = db.from("ad_performance_records").select("client_id, campaign_id, metric_date, spend_amount, clicks, leads, impressions, conversions, source, platform").gte("metric_date", from).lte("metric_date", to).limit(50000);
    let c = db.from("ad_campaigns").select("id, client_id, campaign_name, platform, status");
    let k = db.from("ad_account_connections").select("client_id, platform, status, last_synced_at");
    if (cid) { q = q.eq("client_id", cid); c = c.eq("client_id", cid); k = k.eq("client_id", cid); }
    const [{ data: r }, { data: cc }, { data: kk }] = await Promise.all([q, c, k]);
    setRows((r || []) as SpendRow[]); setCamps((cc || []) as Campaign[]); setConns((kk || []) as any[]);
  };
  useEffect(() => { load(); }, [cid, period, year]); // eslint-disable-line react-hooks/exhaustive-deps

  const t = useMemo(() => spendTable(rows || [], camps, period), [rows, camps, period]);
  const live = conns.filter((x) => /connected|active|live/i.test(x.status || ""));
  const name = (id: string) => clients?.find((x) => x.id === id)?.name || "";

  const save = async () => {
    const client = fixedClientId || form.client;
    const amount = Number(form.amount);
    if (!client || !form.from || !(amount >= 0)) { toast.error("Pick the client, the dates and the amount"); return; }
    let campaign = form.campaign;
    if (!campaign && form.newName.trim()) {
      const { data, error } = await db.from("ad_campaigns").insert({ client_id: client, campaign_name: form.newName.trim(), platform: form.platform, status: "active" }).select("id").single();
      if (error) { toast.error(error.message); return; }
      campaign = data.id;
    }
    if (!campaign) { toast.error("Pick a campaign or name a new one"); return; }
    // Spread the amount over the days, one row a day, so months and quarters split it correctly.
    const start = new Date(`${form.from}T00:00:00Z`), end = new Date(`${(form.to || form.from)}T00:00:00Z`);
    const days: string[] = [];
    for (let d = new Date(start); d <= end && days.length < 400; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
    if (!days.length) { toast.error("The end date is before the start"); return; }
    const per = Math.round((amount / days.length) * 100) / 100, leads = Number(form.leads) || 0;
    const plat = camps.find((x) => x.id === campaign)?.platform || form.platform;
    const { error } = await db.from("ad_performance_records").insert(days.map((d, i) => ({ client_id: client, campaign_id: campaign, metric_date: d, spend_amount: i === days.length - 1 ? Math.round((amount - per * (days.length - 1)) * 100) / 100 : per,
      leads: i === 0 ? leads : 0, source: "manual", platform: plat })));
    if (error) { toast.error(error.message); return; }
    toast.success(`${usd0(amount)} saved`); setAdding(false); setForm({ ...form, amount: "", leads: "", newName: "" }); load();
  };

  return (
    <div className={`${card} p-4`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><DollarSign className="h-3.5 w-3.5 text-emerald-300" />Ad spend by campaign</p>
        {live.length > 0 ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200"><Radio className="h-3 w-3" />Live from {[...new Set(live.map((x) => x.platform))].join(" & ")}</span>
          : <span className="text-[10px] text-white/40">Typed by NewLight · numbers switch to live when Google or Meta is connected</span>}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {!fixedClientId && clients && <select className={input} value={clientId} onChange={(e) => setClientId(e.target.value)} aria-label="Client"><option value="">Every client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          <div className="flex rounded-lg border border-white/10 p-0.5">{(["month", "quarter", "year"] as Period[]).map((p) => (
            <button key={p} onClick={() => setPeriod(p)} className={`rounded-md px-2 py-1 text-[11px] capitalize ${period === p ? "bg-white/10 text-white" : "text-white/50"}`}>{p}</button>))}</div>
          {period !== "year" && <select className={input} value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">{[0, 1, 2].map((d) => { const y = new Date().getFullYear() - d; return <option key={y} value={y}>{y}</option>; })}</select>}
          {canEdit && <button onClick={() => setAdding(!adding)} className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-white/75 hover:text-white"><Plus className="mr-1 inline h-3 w-3" />Add spend</button>}
        </div>
      </div>
      {adding && (
        <div className="mb-3 grid gap-2 rounded-xl border border-white/10 p-3 sm:grid-cols-4">
          {!fixedClientId && <select className={input} value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value, campaign: "" })}><option value="">Client…</option>{(clients || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          <select className={input} value={form.campaign} onChange={(e) => setForm({ ...form, campaign: e.target.value })}>
            <option value="">New campaign…</option>{camps.filter((c) => c.client_id === (fixedClientId || form.client)).map((c) => <option key={c.id} value={c.id}>{c.campaign_name}</option>)}
          </select>
          {!form.campaign && <><input className={input} placeholder="New campaign name" value={form.newName} onChange={(e) => setForm({ ...form, newName: e.target.value })} />
            <select className={input} value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}><option value="google">Google</option><option value="meta">Meta</option><option value="linkedin">LinkedIn</option><option value="other">Other</option></select></>}
          <label className="text-[10px] text-white/45">From<input type="date" className={`${input} mt-0.5 w-full`} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} /></label>
          <label className="text-[10px] text-white/45">To<input type="date" className={`${input} mt-0.5 w-full`} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></label>
          <input className={input} inputMode="decimal" placeholder="Amount spent ($)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <input className={input} inputMode="numeric" placeholder="Leads (optional)" value={form.leads} onChange={(e) => setForm({ ...form, leads: e.target.value })} />
          <div className="flex gap-2 sm:col-span-4"><button onClick={save} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Save spend</button><button onClick={() => setAdding(false)} className="text-xs text-white/50">Cancel</button>
            <span className="self-center text-[10px] text-white/40">Spread evenly over the dates, so months and quarters split it right.</span></div>
        </div>
      )}
      {!rows ? <p className="py-4 text-center text-xs text-white/40">Loading…</p> : t.lines.length === 0 ? <p className="py-4 text-center text-xs text-white/45">No ad spend recorded {cid ? "for this client " : ""}in this time.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-white/40"><tr>
              <th className="py-1.5 pr-3 font-medium">Campaign</th>{!cid && <th className="py-1.5 pr-3 font-medium">Client</th>}
              {t.cols.map((k) => <th key={k} className="whitespace-nowrap py-1.5 pr-3 text-right font-medium">{periodLabel(k, period)}</th>)}
              <th className="py-1.5 pr-3 text-right font-medium">Total</th><th className="py-1.5 text-right font-medium">Cost per lead</th>
            </tr></thead>
            <tbody className="divide-y divide-white/5">
              {t.lines.map((l) => {
                const c = camps.find((x) => x.id === l.campaign_id);
                return (
                  <tr key={l.campaign_id || "-"}>
                    <td className="py-1.5 pr-3 text-white/85">{l.name}<span className="ml-1.5 text-[10px] capitalize text-white/40">{l.platform}</span>{l.live && <span className="ml-1 text-[9px] text-emerald-300">live</span>}</td>
                    {!cid && <td className="py-1.5 pr-3 text-white/55">{c ? name(c.client_id) : ""}</td>}
                    {t.cols.map((k) => <td key={k} className="py-1.5 pr-3 text-right text-white/70">{l.byPeriod[k] ? usd0(l.byPeriod[k]) : "—"}</td>)}
                    <td className="py-1.5 pr-3 text-right font-semibold text-white">{usd0(l.total)}</td>
                    <td className="py-1.5 text-right text-white/60">{l.leads ? usd0(l.total / l.leads) : "—"}</td>
                  </tr>
                );
              })}
              <tr className="font-semibold"><td className="py-1.5 pr-3 text-white/70">All campaigns</td>{!cid && <td />}{t.cols.map((k) => <td key={k} className="py-1.5 pr-3 text-right text-white">{usd0(t.totals[k] || 0)}</td>)}<td className="py-1.5 pr-3 text-right text-white">{usd0(t.grand)}</td><td /></tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
