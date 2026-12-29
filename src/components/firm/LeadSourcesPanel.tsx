/**
 * Lead sources (Dec 23 2026, Niko): where a financial firm's own leads come in — a private webhook link per source
 * (Google Ads lead forms, Zapier, Calendly, Typeform, vendor posts, website forms) and a CSV upload. Every lead goes
 * through firm_intake_add (dedupe within the firm, DNC check, round-robin to a salesperson) and is logged in
 * firm_lead_intake. Data: firm_intake_sources, firm_lead_intake, firm_intake_new_source / firm_intake_new_token (migration 0094).
 */
import { DoneForYou } from "@/components/firm/DoneForYou";
import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Link2, Upload, Pause, Play, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { parseCsv } from "@/lib/firmWorkspace";
import { normalizeIntake } from "../../../supabase/functions/_shared/intakeRules";

const db = supabase as any;
const card = { background: "rgba(255,255,255,0.03)" };
const inp = "rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/35";
const BASIS: { k: string; l: string }[] = [
  { k: "inquiry", l: "They asked to be contacted (form, ad, inquiry)" },
  { k: "consented", l: "Bought lead with written consent (TrustedForm / Jornaya)" },
  { k: "firm_customer", l: "Existing clients or past customers" },
  { k: "b2b_public", l: "Business contacts from public data" },
  { k: "mail_only", l: "Mail or email only — never call" },
];
const STATUS_TONE: Record<string, string> = { added: "text-emerald-300", duplicate: "text-white/55", review: "text-amber-300", test: "text-sky-300", rejected: "text-rose-300", new: "text-white/55" };
const intakeUrl = (token: string) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/firm-lead-intake?t=${token}`;

interface Source { id: string; name: string; vendor: string | null; contact_basis: string; active: boolean; last_received_at: string | null; created_at: string }
interface Intake { id: string; pipe: string; vendor: string | null; status: string; note: string | null; received_at: string; normalized: any }

export function LeadSourcesPanel({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [log, setLog] = useState<Intake[]>([]);
  const [name, setName] = useState(""); const [vendor, setVendor] = useState(""); const [basis, setBasis] = useState("inquiry"); const [gkey, setGkey] = useState("");
  const [fresh, setFresh] = useState<{ id: string; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [csv, setCsv] = useState<{ name: string; rows: Record<string, string>[] } | null>(null);
  const [csvSource, setCsvSource] = useState("");
  const [csvResult, setCsvResult] = useState<Record<string, number> | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const [s, l] = await Promise.all([
      db.from("firm_intake_sources").select("id, name, vendor, contact_basis, active, last_received_at, created_at").eq("client_id", clientId).order("created_at"),
      db.from("firm_lead_intake").select("id, pipe, vendor, status, note, received_at, normalized").eq("client_id", clientId).order("received_at", { ascending: false }).limit(25),
    ]);
    setSources((s.data || []) as Source[]); setLog((l.data || []) as Intake[]);
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    setBusy(true);
    const { data, error } = await db.rpc("firm_intake_new_source", { p_client_id: clientId, p_name: name, p_vendor: vendor || null, p_basis: basis, p_assign_to: null, p_google_key: gkey || null });
    setBusy(false);
    if (error) return toast.error(error.message);
    setFresh(data); setName(""); setVendor(""); setGkey(""); load();
  };
  const newToken = async (s: Source) => {
    if (!window.confirm(`Make a new link for ${s.name}? The old link stops working.`)) return;
    const { data, error } = await db.rpc("firm_intake_new_token", { p_source_id: s.id });
    if (error) return toast.error(error.message);
    setFresh({ id: s.id, token: data });
  };
  const toggle = async (s: Source) => {
    const { error } = await db.from("firm_intake_sources").update({ active: !s.active }).eq("id", s.id);
    if (error) return toast.error(error.message);
    load();
  };
  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success("Copied"));

  const readCsv = async (f: File) => {
    const rows = parseCsv(await f.text());
    if (rows.length < 2) return toast.error("That file has no rows.");
    const [h, ...data] = rows;
    setCsv({ name: f.name, rows: data.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""]))) });
    setCsvResult(null);
  };
  const runCsv = async () => {
    if (!csv) return;
    setBusy(true);
    const out: Record<string, number> = {};
    const src = sources?.find((s) => s.id === csvSource);
    for (const row of csv.rows.slice(0, 5000)) {
      const n = normalizeIntake(row, { vendor: src?.vendor || src?.name || csv.name.replace(/\.csv$/i, "") });
      if (n.reject) { out.rejected = (out.rejected || 0) + 1; continue; }
      if (src && !n.lead.contact_basis) n.lead.contact_basis = src.contact_basis;
      const { data, error } = await db.rpc("firm_intake_add", { p_client_id: clientId, p_source_id: src?.id ?? null, p_pipe: "csv", p_lead: n.lead, p_raw: row, p_is_test: false });
      const k = error ? "error" : String(data?.status || "added");
      out[k] = (out[k] || 0) + 1;
    }
    setBusy(false); setCsvResult(out); setCsv(null); load();
    toast.success(`${out.added || 0} leads added`);
  };

  if (!canManage) return null;
  return (
    <div className="rounded-2xl border border-white/10 p-4 sm:p-5 space-y-4" style={card}>
      <DoneForYou does="we make these links and install them in your ads, Zapier, Calendly and lead vendors." />
      <div>
        <p className="text-sm font-semibold text-white flex items-center gap-2"><Link2 className="h-4 w-4" /> Your lead sources</p>
        <p className="mt-1 text-[12px] text-white/55">Each source gets a private link. Paste it into Google Ads (lead form webhook), Zapier, Calendly, Typeform or your lead vendor. New leads land in the Dialer within seconds, assigned round-robin. Duplicates and Do Not Call numbers are caught; test leads are logged and never dialed.</p>
      </div>

      {fresh && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-3">
          <p className="text-xs font-semibold text-emerald-200">Copy this link now — it's shown only once.</p>
          <div className="mt-2 flex gap-2"><input readOnly className={`${inp} flex-1 font-mono text-[11px]`} value={intakeUrl(fresh.token)} /><button onClick={() => copy(intakeUrl(fresh.token))} className="rounded-lg border border-white/15 px-3 text-xs text-white"><Copy className="h-3.5 w-3.5" /></button></div>
          <p className="mt-2 text-[11px] text-white/60">Vendor only sends emails? Forward them to {import.meta.env.VITE_INBOUND_DOMAIN ? <span className="font-mono text-white/85">leads+{fresh.token}@{import.meta.env.VITE_INBOUND_DOMAIN}</span> : <>your private forwarding address (ask NewLight to turn it on)</>} and each one becomes a lead.</p>
          <p className="mt-2 text-[11px] text-white/50">Google Ads: Lead form → Lead delivery → Webhook URL = this link, Key = the key you entered below. Zapier: "Webhooks by Zapier → POST" to this link with the lead's fields.</p>
          <button onClick={() => setFresh(null)} className="mt-2 text-[11px] text-white/50 underline">Done</button>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input className={inp} placeholder="Source name (e.g. Google Ads – retirement)" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={inp} placeholder="Vendor (optional)" value={vendor} onChange={(e) => setVendor(e.target.value)} />
        <select className={inp} value={basis} onChange={(e) => setBasis(e.target.value)}>{BASIS.map((b) => <option key={b.k} value={b.k}>{b.l}</option>)}</select>
        <input className={inp} placeholder="Google Ads key (optional)" value={gkey} onChange={(e) => setGkey(e.target.value)} />
      </div>
      <button disabled={busy || !name.trim()} onClick={add} className="rounded-lg bg-[hsl(211,96%,56%)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Add source and make its link</button>

      {sources && sources.length > 0 && (
        <div className="divide-y divide-white/5">
          {sources.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <p className="text-white truncate">{s.name}{s.vendor ? <span className="text-white/45"> · {s.vendor}</span> : null}{!s.active && <span className="ml-2 text-[10px] text-amber-300">PAUSED</span>}</p>
                <p className="text-[11px] text-white/45">{BASIS.find((b) => b.k === s.contact_basis)?.l || s.contact_basis} · {s.last_received_at ? `last lead ${new Date(s.last_received_at).toLocaleString()}` : "no leads yet"}</p>
              </div>
              <div className="flex gap-1.5">
                <button onClick={() => newToken(s)} className="rounded-lg border border-white/15 px-2 py-1 text-[11px] text-white/75 inline-flex items-center gap-1"><RefreshCw className="h-3 w-3" /> New link</button>
                <button onClick={() => toggle(s)} className="rounded-lg border border-white/15 px-2 py-1 text-[11px] text-white/75 inline-flex items-center gap-1">{s.active ? <><Pause className="h-3 w-3" /> Pause</> : <><Play className="h-3 w-3" /> Resume</>}</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-white/10 p-3">
        <p className="text-xs font-semibold text-white">Upload a lead list (CSV)</p>
        <p className="mt-1 text-[11px] text-white/50">Columns are matched by name (name, first/last name, phone, email, state, assets, timeline, message, lead id…). Anything else is kept on the lead. Up to 5,000 rows.</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input ref={file} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && readCsv(e.target.files[0])} />
          <button onClick={() => file.current?.click()} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85 inline-flex items-center gap-1.5"><Upload className="h-3.5 w-3.5" /> {csv ? csv.name : "Choose file"}</button>
          <select className={inp} value={csvSource} onChange={(e) => setCsvSource(e.target.value)}><option value="">No source (vendor = file name)</option>{(sources || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          {csv && <button disabled={busy} onClick={runCsv} className="rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Adding…" : `Add ${csv.rows.length} leads`}</button>}
        </div>
        {csvResult && <p className="mt-2 text-[11px] text-white/65">{Object.entries(csvResult).map(([k, v]) => `${v} ${k}`).join(" · ")}</p>}
      </div>

      {log.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-white/80">Latest leads in</p>
          <div className="mt-1 divide-y divide-white/5 text-[12px]">
            {log.map((l) => (
              <div key={l.id} className="flex justify-between gap-2 py-1.5">
                <span className="truncate text-white/75">{l.normalized?.name || l.normalized?.email || "Lead"} <span className="text-white/40">· {l.vendor || l.pipe}</span></span>
                <span className="shrink-0"><span className={STATUS_TONE[l.status] || "text-white/55"}>{l.status}</span>{l.note ? <span className="text-white/40"> · {l.note}</span> : null} <span className="text-white/35">{new Date(l.received_at).toLocaleDateString()}</span></span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
