import { useCallback, useEffect, useRef, useState } from "react";
import { Stethoscope, Building2, FileSpreadsheet, Landmark, Plug, Search, Download, Ban, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useActingUser } from "@/pages/rep/repContext";
import { useFirm } from "./FirmLayout";
import { PageHeader, card, db, inputCls, NotReady } from "./firmUi";
import { normalizePhone } from "@/lib/firmDialRules";
import { parseCsv, guessMapping } from "@/lib/firmWorkspace";

type Src = "npi" | "sos" | "csv" | "5500" | "vendor";
const SOURCES: { k: Src; l: string; d: string; icon: any; live: boolean }[] = [
  { k: "npi", l: "Doctors, dentists & clinics", d: "Official CMS provider registry. Practice name, specialty, address, office phone.", icon: Stethoscope, live: true },
  { k: "sos", l: "New businesses", d: "New LLCs and corporations from state registries (Colorado, Connecticut today).", icon: Building2, live: true },
  { k: "csv", l: "Upload a list", d: "A list you already have. Mark whether they agreed to be contacted.", icon: Upload, live: true },
  { k: "5500", l: "Businesses with retirement plans", d: "Department of Labor Form 5500 filings: plan sponsor, assets, signer.", icon: Landmark, live: false },
  { k: "vendor", l: "Lead vendors", d: "Consented leads sent straight in from vendors you choose.", icon: Plug, live: false },
];
const STATUS_L: Record<string, string> = { new: "New", working: "Working", callback: "Callback", booked: "Booked", not_interested: "Not interested", dnc: "Do not call", dead: "Dead" };

export default function FirmLeadFinder() {
  const { firm } = useFirm();
  const { user } = useWorkspace();
  const acting = useActingUser();
  const [src, setSrc] = useState<Src>(firm.firm_type === "insurance" ? "sos" : "npi");
  const [f, setF] = useState<any>({ state: "", city: "", zips: "", specialty: "", sos_state: "CO", since: "", max: 200, org_only: false });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ count: number; preview: any[] } | null>(null);
  const [pool, setPool] = useState<any[] | null>(null);
  const [missing, setMissing] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [csvConsent, setCsvConsent] = useState("");

  const load = useCallback(async () => {
    let q = db.from("firm_lead_pool").select("id, source, business_name, contact_name, title, phone, city, state, status, attempts, created_at").eq("client_id", firm.id);
    if (acting.rep) q = q.eq("assigned_to", acting.id); // a salesman sees the leads in their own list
    const { data, error } = await q.order("created_at", { ascending: false }).limit(300);
    if (error && /does not exist|schema cache/i.test(error.message)) return setMissing(true);
    setPool(data || []);
  }, [firm.id, acting.id, acting.rep]);
  useEffect(() => { load(); }, [load]);
  if (missing) return <><PageHeader title="Lead Finder" /><NotReady /></>;

  const run = async (previewOnly: boolean) => {
    if (acting.readOnly && !previewOnly) return toast.info("Preview only: the salesman pulls leads from their own account.");
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("firm-lead-finder", { body: { client_id: firm.id, source: src, filters: f, preview: previewOnly } });
    setBusy(false);
    if (error || data?.error) return toast.error(data?.error || error?.message || "Search failed");
    if (previewOnly) setPreview(data);
    else { toast.success(`Added ${data.added} new leads${data.skipped ? ` (${data.skipped} already in your pool)` : ""}`); setPreview(null); load(); }
  };
  const uploadCsv = async (fl: File) => {
    const [headers, ...rows] = parseCsv(await fl.text());
    if (!rows.length) return toast.error("No rows in that file");
    const m = guessMapping(headers);
    const col = (r: string[], h?: string) => (h ? (r[headers.indexOf(h)] || "").trim() : "");
    const biz = headers.find((h) => /company|business|organization|account/i.test(h));
    const phoneH = headers.find((h) => /phone|mobile|cell/i.test(h));
    const out = rows.map((r) => ({
      client_id: firm.id, source: "csv", business_name: col(r, biz) || col(r, m.name) || [col(r, m.first_name), col(r, m.last_name)].filter(Boolean).join(" "),
      contact_name: [col(r, m.first_name), col(r, m.last_name)].filter(Boolean).join(" ") || col(r, m.name), phone: col(r, phoneH) || null, phone_normalized: normalizePhone(col(r, phoneH)) || null,
      email: col(r, m.email) || null, city: col(r, m.city) || null, state: col(r, m.state).toUpperCase().slice(0, 2) || null,
      is_business: !!biz, consent_source: csvConsent || null, created_by: user?.id, ...(acting.rep ? { assigned_to: acting.id } : {}),
    })).filter((x) => x.business_name);
    const { error } = await db.from("firm_lead_pool").insert(out);
    if (error) return toast.error(error.message);
    toast.success(`Added ${out.length} leads`); load();
  };
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }));
  const counts = (pool || []).reduce((a: Record<string, number>, x) => ({ ...a, [x.status]: (a[x.status] || 0) + 1 }), {});

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title={acting.rep ? "Lead Sourcing" : "Lead Finder"} sub={acting.rep ? "Pull fresh business leads from official public data straight into your list, ready for the Dialer." : "Pull fresh leads from official public data into your lead pool, ready for the dialer."} />
      <div className="grid gap-2 sm:grid-cols-5 mb-4">
        {SOURCES.map((s) => (
          <button key={s.k} onClick={() => { setSrc(s.k); setPreview(null); }} className={`text-left rounded-xl border p-3 ${src === s.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.12)]" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"}`}>
            <s.icon className="h-4 w-4 text-[hsl(197,92%,68%)]" />
            <p className="mt-2 text-sm font-semibold text-white">{s.l}</p>
            <p className="text-[10px] text-white/45 mt-0.5">{s.live ? s.d : "Coming next"}</p>
          </button>
        ))}
      </div>

      <div className={`${card} p-5 mb-4`}>
        <p className="text-sm text-white/70 mb-3">{SOURCES.find((s) => s.k === src)?.d}</p>
        {src === "npi" && (
          <div className="grid gap-2 sm:grid-cols-4">
            <Input className={inputCls} placeholder="Specialty (e.g. Dentist, Family Medicine)" value={f.specialty} onChange={(e) => set("specialty", e.target.value)} />
            <Input className={inputCls} placeholder="State (e.g. TX)" value={f.state} onChange={(e) => set("state", e.target.value)} />
            <Input className={inputCls} placeholder="City" value={f.city} onChange={(e) => set("city", e.target.value)} />
            <Input className={inputCls} placeholder="ZIPs (comma separated)" value={f.zips} onChange={(e) => set("zips", e.target.value)} />
            <label className="flex items-center gap-2 text-xs text-white/60 sm:col-span-4"><input type="checkbox" checked={f.org_only} onChange={(e) => set("org_only", e.target.checked)} /> Practices and clinics only (skip individual providers)</label>
          </div>
        )}
        {src === "sos" && (
          <div className="grid gap-2 sm:grid-cols-4">
            <select value={f.sos_state} onChange={(e) => set("sos_state", e.target.value)} className={`rounded-md border px-3 text-sm ${inputCls}`}>
              {["CO", "CT"].map((s) => <option key={s} className="bg-[hsl(220,35%,12%)]">{s}</option>)}
            </select>
            <Input className={inputCls} placeholder="City (optional)" value={f.city} onChange={(e) => set("city", e.target.value)} />
            <Input className={inputCls} type="date" value={f.since} onChange={(e) => set("since", e.target.value)} />
            <p className="text-[11px] text-white/40 self-center">Formed on or after this date (default: last 30 days)</p>
          </div>
        )}
        {src === "csv" && (
          <div className="flex flex-wrap items-center gap-2">
            <select value={csvConsent} onChange={(e) => setCsvConsent(e.target.value)} className={`rounded-md border px-3 py-2 text-sm ${inputCls}`}>
              <option value="" className="bg-[hsl(220,35%,12%)]">No consent to contact (cold list)</option>
              <option value="opt-in form" className="bg-[hsl(220,35%,12%)]">They opted in (form / event)</option>
              <option value="existing relationship" className="bg-[hsl(220,35%,12%)]">Existing clients or contacts</option>
              <option value="vendor with consent" className="bg-[hsl(220,35%,12%)]">Vendor list with documented consent</option>
            </select>
            <input ref={file} type="file" accept=".csv" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) uploadCsv(x); e.target.value = ""; }} />
            <Button onClick={() => file.current?.click()} className="bg-[hsl(211,96%,55%)]"><FileSpreadsheet className="h-4 w-4 mr-1" /> Choose CSV</Button>
          </div>
        )}
        {(src === "5500" || src === "vendor") && <p className="text-sm text-white/45">This source is being connected.</p>}
        {(src === "npi" || src === "sos") && (
          <div className="mt-4 flex gap-2">
            <Button variant="outline" disabled={busy} className="border-white/15 bg-transparent text-white" onClick={() => run(true)}><Search className="h-4 w-4 mr-1" /> {busy ? "Searching…" : "Preview"}</Button>
            <Button disabled={busy || !preview?.count} className="bg-emerald-600 hover:bg-emerald-700" onClick={() => run(false)}><Download className="h-4 w-4 mr-1" /> Add {preview?.count ?? ""} to my pool</Button>
          </div>
        )}
        {preview && (
          <div className="mt-4 overflow-x-auto rounded-lg border border-white/10">
            <p className="px-3 pt-2 text-xs text-white/50">{preview.count} found · first 10</p>
            <table className="w-full text-xs text-white/75"><tbody>
              {preview.preview.map((x: any, i: number) => <tr key={i} className="border-t border-white/5"><td className="px-3 py-2">{x.business_name}</td><td className="px-3 py-2">{x.title}</td><td className="px-3 py-2">{x.city}, {x.state}</td><td className="px-3 py-2">{x.phone || "—"}</td></tr>)}
            </tbody></table>
          </div>
        )}
      </div>

      <div className={`${card} p-5`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mr-2">Your lead pool</p>
          {Object.entries(counts).map(([k, v]) => <span key={k} className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-white/70">{STATUS_L[k] || k} {v as number}</span>)}
        </div>
        {pool === null ? <p className="text-sm text-white/40">Loading…</p> : pool.length === 0 ? <p className="text-sm text-white/45">No leads yet. Pull some above.</p> : (
          <div className="max-h-[28rem] overflow-y-auto divide-y divide-white/5">
            {pool.map((x) => (
              <div key={x.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1"><p className="text-white truncate">{x.business_name}</p><p className="text-[11px] text-white/45 truncate">{[x.contact_name, x.title, [x.city, x.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p></div>
                <span className="text-[11px] text-white/50">{x.phone || "no phone"}</span>
                <span className="text-[10px] rounded-full bg-white/[0.06] px-2 py-0.5 text-white/60">{STATUS_L[x.status]}</span>
                {x.status === "new" && <button title="Remove from pool" onClick={async () => { await db.from("firm_lead_pool").update({ status: "dead" }).eq("id", x.id); load(); }} className="text-white/30 hover:text-red-300"><Ban className="h-4 w-4" /></button>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
