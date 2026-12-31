// Lead Sourcing (Dec 16 2026): load the firm's lead pool (public registries or an uploaded list) and hand leads to
// salespeople. Salespeople then work them in My Work. Business registries only; consumer lists need a consent source.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Database, Send, Upload, Users } from "lucide-react";
import { toast } from "sonner";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { LeadSourcesPanel } from "@/components/firm/LeadSourcesPanel";
import { PoolAutopilotPanel } from "@/components/firm/PoolAutopilotPanel";
import { SearchesPanel } from "@/components/firm/SearchesPanel";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { csvToPool, guessPoolMapping, poolSummary, POOL_FIELDS, POOL_LABELS, type PoolField, type PoolRow } from "@/lib/firmLeadPool";
import { parseCsv } from "@/lib/firmWorkspace";
import { isSalesperson } from "@/lib/firmModules";
import { useFirmSession } from "@/lib/firmTeam";

const db = supabase as any;
export const card = { background: "hsla(218,42%,10%,.7)" };
export const input = "w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-[hsl(211,96%,60%)]/50 focus:outline-none";
export const primary = { background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" };
const SOS_STATES = ["CO", "CT", "NY", "OR"];

export default function FirmLeadSourcing() {
  const scope = getAccountScope()!;
  const { canManageTeam } = useFirmSession();
  const [pool, setPool] = useState<PoolRow[] | null>(null);
  const [reps, setReps] = useState<{ user_id: string; name: string }[]>([]);
  const load = useCallback(async () => {
    const [{ data: p }, { data: m }] = await Promise.all([
      db.from("firm_lead_pool").select("state, city, status, assigned_to").limit(20000),
      db.from("firm_team_members").select("user_id, full_name, email, position, status").neq("status", "removed"),
    ]);
    setPool((p || []) as PoolRow[]);
    setReps(((m || []) as any[]).filter((x) => x.user_id && isSalesperson(x.position)).map((x) => ({ user_id: x.user_id, name: x.full_name || x.email })));
  }, []);
  useEffect(() => { load(); }, [load]);
  const sum = useMemo(() => poolSummary(pool || []), [pool]);

  return (
    <div className="space-y-6">
      <NewLightHero title="Lead Sourcing" subtitle="Load the lead pool from public registries or your own list, then hand leads to your salespeople." />
      {/* Dec 23 2026: the firm's own lead links / CSV and the DOL 5500 autopilot also live here, so managers who don't sell can reach them. */}
      {/* Dec 31 2026 (Niko): recruiters switch candidate leads on/off and add role + city searches here too. */}
      {scope.firmType === "recruiter" && <SearchesPanel clientId={scope.clientId} canManage={canManageTeam} />}
      <LeadSourcesPanel clientId={scope.clientId} canManage={canManageTeam} />
      {["ria", "advisor", "hybrid", "insurance"].includes(scope.firmType || "") && <PoolAutopilotPanel clientId={scope.clientId} canManage={canManageTeam} />}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["In the pool", sum.total], ["Available", sum.available], ["With a salesman", sum.assigned], ["Do not call", sum.dnc]].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-white/10 p-4" style={card}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">{l}</p>
            <p className="mt-1 text-2xl font-bold text-white">{pool === null ? "…" : (v as number).toLocaleString()}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <RegistryPull onDone={load} />
        <ListUpload onDone={load} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <HandOut reps={reps} states={sum.states} canAssign={canManageTeam} onDone={load} />
        <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
          <p className="text-sm font-semibold text-white">Available by city</p>
          {sum.cities.length === 0 ? <p className="mt-3 text-sm text-white/45">Nothing available yet. Pull from a registry or upload a list.</p> : (
            <div className="mt-3 space-y-2">
              {sum.cities.map((c) => (
                <div key={c.city} className="flex items-center gap-3 text-sm">
                  <span className="w-40 shrink-0 truncate text-white/75">{c.city}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-[hsl(211,96%,60%)]" style={{ width: `${Math.max(4, (c.count / sum.cities[0].count) * 100)}%` }} /></div>
                  <span className="w-12 text-right text-white/60">{c.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="text-[11px] text-white/35">Registries give business numbers. Uploaded consumer lists need a consent source,.</p>
    </div>
  );
}

function RegistryPull({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ source: "npi", state: "", city: "", specialty: "", zips: "", max: "200" });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ count: number; preview: any[] } | null>(null);
  const run = async (dry: boolean) => {
    if (!f.state) { toast.error("Pick a state"); return; }
    setBusy(true);
    const filters = f.source === "npi" ? { state: f.state, city: f.city, specialty: f.specialty, zips: f.zips, max: Number(f.max) || 200, org_only: true } : f.source === "formd" ? { state: f.state, max: 40 } : { sos_state: f.state, city: f.city, max: Number(f.max) || 200 };
    const { data, error } = await supabase.functions.invoke("firm-lead-finder", { body: { source: f.source, filters, preview: dry } });
    setBusy(false);
    if (error || data?.error) { toast.error(data?.error || error?.message || "Search failed"); return; }
    if (dry) setPreview(data);
    else { toast.success(`${data.added} new leads added (${data.skipped} already in the pool)`); setPreview(null); onDone(); }
  };
  return (
    <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
      <div className="flex items-center gap-2"><Database className="h-4 w-4 text-[hsl(var(--nl-neon))]" /><p className="text-sm font-semibold text-white">Public registries</p></div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <select className={input} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value, state: "" })}>
          <option value="npi">Doctors, dentists & clinics (CMS registry)</option>
          <option value="sos">New business filings (CO, CT)</option>
          <option value="formd">Companies that just raised money (SEC Form D)</option>
        </select>
        {f.source === "sos"
          ? <select className={input} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })}><option value="">State…</option>{SOS_STATES.map((s) => <option key={s}>{s}</option>)}</select>
          : <input className={input} placeholder="State (e.g. TX)" maxLength={2} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} />}
        <input className={input} placeholder="City (optional)" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
        {f.source === "npi" && <input className={input} placeholder="Specialty, e.g. Dentist (optional)" value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} />}
        {f.source === "npi" && <input className={input} placeholder="ZIPs, comma separated (optional)" value={f.zips} onChange={(e) => setF({ ...f, zips: e.target.value })} />}
        <input className={input} placeholder="Most to pull" inputMode="numeric" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value.replace(/\D/g, "") })} />
      </div>
      <div className="mt-3 flex gap-2">
        <button disabled={busy} onClick={() => run(true)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75 disabled:opacity-50">Preview</button>
        <button disabled={busy} onClick={() => run(false)} className="rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={primary}>{busy ? "Working…" : "Add to pool"}</button>
      </div>
      {preview && (
        <div className="mt-3 rounded-xl border border-white/10 p-3">
          <p className="text-xs text-white/60">{preview.count} found. First few:</p>
          {preview.preview.map((x: any) => <p key={x.external_id} className="mt-1 truncate text-xs text-white/75">{x.business_name} · {x.city}, {x.state}{x.phone ? ` · ${x.phone}` : ""}</p>)}
        </div>
      )}
    </div>
  );
}

function ListUpload({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [map, setMap] = useState<Partial<Record<PoolField, string>>>({});
  const [consent, setConsent] = useState("");
  const [listName, setListName] = useState("");
  const [isBusiness, setIsBusiness] = useState(true);
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File | null) => {
    if (!file) return;
    const t = await file.text();
    const h = (parseCsv(t)[0] || []).map((x) => x.trim());
    setText(t); setHeaders(h); setMap(guessPoolMapping(h)); setListName(file.name.replace(/\.csv$/i, ""));
  };
  const parsed = useMemo(() => (text ? csvToPool(text, map, { consent, isBusiness, listName }) : null), [text, map, consent, isBusiness, listName]);
  const save = async () => {
    if (!parsed?.rows.length) { toast.error("Nothing to upload"); return; }
    if (!consent.trim()) { toast.error("Say where this list came from (consent source)"); return; }
    setBusy(true);
    // Leads already uploaded under this list name are skipped (the pool keeps one row per source + key).
    const have = new Set<string>();
    const src = parsed.rows[0].source;
    for (let i = 0; i < parsed.rows.length; i += 300) {
      const { data } = await db.from("firm_lead_pool").select("external_id").eq("source", src).in("external_id", parsed.rows.slice(i, i + 300).map((r) => r.external_id));
      for (const x of data || []) have.add(x.external_id);
    }
    const fresh = parsed.rows.filter((r) => !have.has(r.external_id));
    for (let i = 0; i < fresh.length; i += 500) {
      const { error } = await db.from("firm_lead_pool").insert(fresh.slice(i, i + 500).map((r) => ({ ...r, status: "new" })));
      if (error) { setBusy(false); toast.error(error.message); return; }
    }
    setBusy(false);
    toast.success(`${fresh.length} leads added to the pool${have.size ? ` (${have.size} were already there)` : ""}`);
    setText(""); setHeaders([]); onDone();
  };
  return (
    <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
      <div className="flex items-center gap-2"><Upload className="h-4 w-4 text-[hsl(var(--nl-neon))]" /><p className="text-sm font-semibold text-white">Upload a list (CSV)</p></div>
      <input type="file" accept=".csv,text/csv" onChange={(e) => pick(e.target.files?.[0])} className="mt-3 block w-full text-xs text-white/60 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white" />
      {headers.length > 0 && (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {POOL_FIELDS.map((f) => (
              <label key={f} className="text-[11px] text-white/50">{POOL_LABELS[f]}
                <select className={input} value={map[f] || ""} onChange={(e) => setMap({ ...map, [f]: e.target.value || undefined })}>
                  <option value="">—</option>{headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
            ))}
          </div>
          <input className={`${input} mt-2`} placeholder="List name" value={listName} onChange={(e) => setListName(e.target.value)} />
          <input className={`${input} mt-2`} placeholder="Where it came from / consent (required), e.g. seminar sign-ups 2026" value={consent} onChange={(e) => setConsent(e.target.value)} />
          <label className="mt-2 flex items-center gap-2 text-xs text-white/60"><input type="checkbox" checked={isBusiness} onChange={(e) => setIsBusiness(e.target.checked)} /> Business numbers (uncheck for consumers)</label>
          <div className="mt-3 flex items-center gap-3">
            <button disabled={busy} onClick={save} className="rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={primary}>{busy ? "Uploading…" : `Add ${parsed?.rows.length || 0} to pool`}</button>
            {parsed && parsed.skipped > 0 && <span className="text-[11px] text-white/45">{parsed.skipped} duplicate or blank rows skipped</span>}
          </div>
        </>
      )}
    </div>
  );
}

function HandOut({ reps, states, canAssign, onDone }: { reps: { user_id: string; name: string }[]; states: string[]; canAssign: boolean; onDone: () => void }) {
  const [rep, setRep] = useState("");
  const [count, setCount] = useState("50");
  const [state, setState] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const give = async () => {
    if (!rep) { toast.error("Pick a salesman"); return; }
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("firm_claim_leads", { p_count: Number(count) || 50, p_state: state || null, p_city: city.trim() || null, p_rep: rep });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${data ?? 0} leads moved to ${reps.find((r) => r.user_id === rep)?.name || "the salesman"}'s list`);
    onDone();
  };
  return (
    <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
      <div className="flex items-center gap-2"><Users className="h-4 w-4 text-[hsl(var(--nl-neon))]" /><p className="text-sm font-semibold text-white">Hand out leads</p></div>
      {!canAssign ? <p className="mt-3 text-sm text-white/45">Only the owner or operations can hand out leads.</p> : reps.length === 0 ? (
        <p className="mt-3 text-sm text-white/45">No salespeople with a login yet. Add them in Positions & Access and send their invite.</p>
      ) : (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <select className={input} value={rep} onChange={(e) => setRep(e.target.value)}><option value="">Salesman…</option>{reps.map((r) => <option key={r.user_id} value={r.user_id}>{r.name}</option>)}</select>
            <input className={input} inputMode="numeric" placeholder="How many" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))} />
            <select className={input} value={state} onChange={(e) => setState(e.target.value)}><option value="">Any state</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
            <input className={input} placeholder="City (optional)" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <button disabled={busy} onClick={give} className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50" style={primary}><Send className="h-3.5 w-3.5" /> {busy ? "Moving…" : "Move to their list"}</button>
          <p className="mt-2 text-[11px] text-white/40">Skips do-not-call numbers{getAccountScope()?.firmType === "insurance" ? " and Medicare-flagged leads" : ""}.</p>
        </>
      )}
    </div>
  );
}
