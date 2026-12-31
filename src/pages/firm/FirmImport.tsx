import { CrmHubCard } from "@/components/firm/CrmHubCard";
import { LoxoConnectCard } from "@/components/firm/LoxoConnectCard";
import { DoneForYou } from "@/components/firm/DoneForYou";
import { PlacementImportCard } from "@/components/firm/PlacementImportCard";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Upload, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./firmCtx";
import { PageHeader, card, db } from "./firmUi";
import { CRM_PROVIDERS, IMPORT_FIELDS, guessMapping, parseCsv, toImportRow, type ImportField } from "@/lib/firmWorkspace";

const FIELD_LABEL: Record<ImportField, string> = {
  name: "Household / full name", first_name: "First name", last_name: "Last name", email: "Email", phone: "Phone", city: "City",
  state: "State", status: "Status (client / prospect)", value_amount: "Assets or premium", birth_date: "Birth date", external_id: "CRM record ID / CRD",
  company: "Company / current firm", title: "Title",
};

export default function FirmImport() {
  const { firm, words } = useFirm();
  // Dec 22 2026: recruiters import candidates (people) or hiring firms (companies), and never birth dates.
  const recruiter = (firm as any)?.firm_type === "recruiter";
  const [side, setSide] = useState<"individual" | "business" | "placement">("individual");
  const fields = IMPORT_FIELDS.filter((f) => !(recruiter && f === "birth_date"));
  const { user } = useWorkspace();
  const [provider, setProvider] = useState(recruiter ? "loxo" : "redtail");
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: string[][] } | null>(null);
  const [map, setMap] = useState<Partial<Record<ImportField, string>>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const p = CRM_PROVIDERS.find((x) => x.k === provider)!;

  const read = async (f: File) => {
    const rows = parseCsv(await f.text());
    if (rows.length < 2) return toast.error("That file has no rows.");
    const [headers, ...data] = rows;
    setFile({ name: f.name, headers, rows: data }); setMap(guessMapping(headers)); setResult(null);
  };
  const preview = file ? file.rows.slice(0, 5).map((r) => toImportRow(r, file.headers, map)) : [];
  const run = async () => {
    if (!file) return;
    setBusy(true);
    const rows = file.rows.map((r) => toImportRow(r, file.headers, map)).filter((r) => r.name);
    const skipped = file.rows.length - rows.length;
    let imported = 0;
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200).map((r) => ({
        client_id: firm.id, name: r.name, status: r.status, primary_email: r.email, primary_phone: r.phone, city: r.city, state: r.state,
        value_amount: recruiter ? null : r.value_amount, external_source: provider, external_id: r.external_id, created_by: user?.id,
        notes: r.notes, ...(recruiter ? { kind: side } : {}),
      }));
      const { data, error } = await db.from("firm_households").insert(chunk).select("id, name");
      if (error) { setBusy(false); return toast.error(`Stopped after ${imported}: ${error.message}`); }
      imported += data.length;
      const members = recruiter ? [] : rows.slice(i, i + 200).map((r, j) => r.birth_date ? { client_id: firm.id, household_id: data[j].id, full_name: r.name, relationship: "primary", birth_date: r.birth_date, email: r.email, phone: r.phone } : null).filter(Boolean);
      if (members.length) await db.from("firm_household_members").insert(members);
    }
    await db.from("firm_crm_imports").insert({ client_id: firm.id, provider, file_name: file.name, rows_total: file.rows.length, rows_imported: imported, rows_skipped: skipped, mapping: map, created_by: user?.id });
    setBusy(false); setResult({ imported, skipped }); setFile(null);
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Bring your CRM" sub={`Move your ${words.clients.toLowerCase()} over from the CRM you use today. Nothing in your old CRM changes.`} />
      <div className="mb-4"><DoneForYou does="we move your records over, set the nightly sync and connect your CRM." you="for Wealthbox, your own access token, pasted with us on a call." /></div>
      <div className="grid gap-2 sm:grid-cols-3 mb-4">
        {CRM_PROVIDERS.map((c) => (
          <button key={c.k} onClick={() => setProvider(c.k)} className={`text-left rounded-xl border p-3 backdrop-blur-xl ${provider === c.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,70%,22%,.9)]" : "bg-[hsla(218,42%,9%,.9)] border-white/10 hover:border-white/25"}`}>
            <p className="text-sm font-semibold text-white">{c.l}</p><p className="text-[10px] text-white/45">{c.for}</p>
          </button>
        ))}
      </div>
      <div className={`${card} p-5`}>
        <p className="text-xs font-bold uppercase tracking-wider text-white/60">1 · Export from {p.l}</p>
        <p className="text-sm text-white/70 mt-1">{p.how}</p>
        {recruiter && (
          <div className="mt-4 flex gap-2">
            {([["individual", "Candidates"], ["business", "Hiring firms"], ["placement", "Placements"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setSide(k)} className={`rounded-lg border px-3 py-1.5 text-xs ${side === k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,70%,22%,.9)] text-white" : "border-white/10 text-white/60"}`}>Import as {l}</button>
            ))}
          </div>
        )}
        {recruiter && side === "placement" ? <PlacementImportCard firmId={firm.id} userId={user?.id} /> : <>
        <p className="text-xs font-bold uppercase tracking-wider text-white/60 mt-5">2 · Upload the CSV</p>
        <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ""; }} />
        <Button onClick={() => input.current?.click()} className="mt-2 bg-[hsl(211,96%,55%)]"><Upload className="h-4 w-4 mr-1" /> Choose file</Button>
        {result && <p className="mt-3 text-sm text-emerald-300 flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4" /> Imported {result.imported}{result.skipped ? `, skipped ${result.skipped} with no name` : ""}.</p>}
        {file && (
          <>
            <p className="text-xs font-bold uppercase tracking-wider text-white/60 mt-5">3 · Match the columns · {file.rows.length} rows in {file.name}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {fields.map((f) => (
                <label key={f} className="flex items-center justify-between gap-2 text-xs text-white/70">
                  {FIELD_LABEL[f]}
                  <select value={map[f] || ""} onChange={(e) => setMap({ ...map, [f]: e.target.value || undefined })} className="w-44 rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-white">
                    <option value="" className="bg-[hsl(220,35%,12%)]">—</option>
                    {file.headers.map((h) => <option key={h} value={h} className="bg-[hsl(220,35%,12%)]">{h}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-white/60 mt-5">4 · Check and import</p>
            <div className="mt-2 overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full text-xs text-white/75">
                <thead className="text-white/45"><tr>{(recruiter ? ["Name", "Status", "Email", "City", "Notes", ""] : ["Name", "Status", "Email", "City", "Value", "Birth date"]).map((h) => <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>)}</tr></thead>
                <tbody>{preview.map((r, i) => <tr key={i} className="border-t border-white/5"><td className="px-3 py-2">{r.name || <span className="text-red-300">no name</span>}</td><td className="px-3 py-2">{r.status}</td><td className="px-3 py-2">{r.email}</td><td className="px-3 py-2">{r.city}</td><td className="px-3 py-2">{recruiter ? r.notes : r.value_amount ?? ""}</td><td className="px-3 py-2">{recruiter ? "" : r.birth_date}</td></tr>)}</tbody>
              </table>
            </div>
            <Button onClick={run} disabled={busy || !(map.name || map.first_name || map.last_name)} className="mt-3 bg-emerald-600 hover:bg-emerald-700">{busy ? "Importing…" : `Import ${file.rows.length} rows`}</Button>
          </>
        )}
        </>}
      </div>
      {!recruiter && <WealthboxCard firmId={firm.id} />}
      {!recruiter && <CrmHubCard firmId={firm.id} />}
      {/* Dec 30 2026 (Niko): a recruiter's connected Loxo shows here as his CRM (status, last sync, Sync now). */}
      {recruiter && <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"><p className="mb-2 text-sm font-semibold text-white">Your CRM: Loxo</p><LoxoConnectCard clientId={firm.id} inputCls="border-white/15 bg-black/30 text-white" /></div>}
      <FeedCard firmId={firm.id} provider={provider} side={recruiter ? (side === "placement" ? "individual" : side) : null} />
      <p className="mt-3 text-[11px] text-white/35">Import by file or by a daily link works with any CRM. Two-way sync: HubSpot, Pipedrive, Wealthbox, and any CRM through Zapier or Make.</p>
    </div>
  );
}

// Dec 23 2026: a CSV link read every night (Google Sheet published as CSV, a scheduled CRM export in Dropbox or Drive).
// Re-runs update matches instead of adding duplicates (firm-crm-feed-sync → firm_crm_feed_apply).
function FeedCard({ firmId, provider, side }: { firmId: string; provider: string; side: string | null }) {
  const [feeds, setFeeds] = useState<any[]>([]);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const load = async () => { const { data } = await db.from("firm_crm_feeds").select("*").order("created_at"); setFeeds(data || []); };
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!/^https:\/\//i.test(url.trim())) return toast.error("Paste a link that starts with https://");
    const { error } = await db.from("firm_crm_feeds").insert({ client_id: firmId, url: url.trim(), provider, side });
    if (error) return toast.error(error.message);
    setUrl(""); load(); toast.success("Saved. It runs every night; use Run now to test it.");
  };
  const runNow = async (id: string) => {
    setBusy(id);
    const { data, error } = await supabase.functions.invoke("firm-crm-feed-sync", { body: { feed_id: id } });
    setBusy(null);
    if (error || data?.error) toast.error(data?.error || error?.message);
    else if (data?.status !== "ok") toast.error(data?.status); else toast.success(`Added ${data.counts?.added || 0}, updated ${data.counts?.updated || 0}`);
    load();
  };
  return (
    <div className={`${card} p-5 mt-4`}>
      <p className="text-xs font-bold uppercase tracking-wider text-white/60">Or import every night from a link</p>
      <p className="text-sm text-white/70 mt-1">Schedule your CRM's export to a Dropbox or Google Drive file (or publish a Google Sheet as CSV) and paste the share link. Each night we update existing records and add new ones; nothing is ever deleted.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="min-w-[260px] flex-1 rounded-md border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-white" />
        <Button onClick={add} className="bg-[hsl(211,96%,55%)]">Save link</Button>
      </div>
      {feeds.length > 0 && (
        <ul className="mt-3 space-y-2 text-xs text-white/70">
          {feeds.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-2">
              <span className="max-w-[320px] truncate">{f.url}</span>
              <span className="text-white/40">{f.last_run_at ? `last run ${new Date(f.last_run_at).toLocaleString()} · ${f.last_status === "ok" ? `added ${f.last_counts?.added || 0}, updated ${f.last_counts?.updated || 0}` : f.last_status}` : "not run yet"}</span>
              <button disabled={busy === f.id} onClick={() => runNow(f.id)} className="rounded border border-white/15 px-2 py-0.5">{busy === f.id ? "Running…" : "Run now"}</button>
              <button onClick={async () => { await db.from("firm_crm_feeds").update({ active: !f.active }).eq("id", f.id); load(); }} className="rounded border border-white/15 px-2 py-0.5">{f.active ? "Pause" : "Resume"}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Dec 23 2026: Wealthbox, read nightly with the firm's own personal API token (pasted here by a manager, kept
// server-side only). Households fold together; nothing is written back to Wealthbox.
function WealthboxCard({ firmId }: { firmId: string }) {
  const [st, setSt] = useState<any | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async () => { const { data } = await db.rpc("firm_crm_connection_status", { p_client_id: firmId }); setSt((data || []).find((x: any) => x.provider === "wealthbox") || null); };
  useEffect(() => { load(); }, []);
  const call = async (action: string) => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("firm-crm-connect", { body: { client_id: firmId, provider: "wealthbox", action, token } });
    setBusy(false); setToken("");
    if (error || data?.error) return toast.error(data?.error || error?.message);
    const s = data?.first_sync || data;
    toast.success(action === "disconnect" ? "Disconnected" : s?.status === "ok" ? `Synced: added ${s.counts?.added || 0}, updated ${s.counts?.updated || 0}` : `Connected. Sync: ${s?.status}`);
    load();
  };
  return (
    <div className={`${card} p-5 mt-4`}>
      <p className="text-xs font-bold uppercase tracking-wider text-white/60">Connect Wealthbox</p>
      {st ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/75">
          <span>Connected ({st.account_label}) · {st.last_sync_at ? `last sync ${new Date(st.last_sync_at).toLocaleString()}: ${st.last_status === "ok" ? `added ${st.last_counts?.added || 0}, updated ${st.last_counts?.updated || 0}` : st.last_status}` : "not synced yet"}</span>
          <Button size="sm" disabled={busy} onClick={() => call("sync")} className="bg-[hsl(211,96%,55%)]">{busy ? "Syncing…" : "Sync now"}</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => call("disconnect")} className="border-white/15 bg-transparent text-white">Disconnect</Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-white/70 mt-1">In Wealthbox, open Settings → API Access, create a token, and paste it here. Your households sync every night; nothing is changed in Wealthbox.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Wealthbox API access token" className="min-w-[260px] flex-1 rounded-md border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-white" />
            <Button disabled={busy || token.length < 10} onClick={() => call("connect")} className="bg-[hsl(211,96%,55%)]">{busy ? "Connecting…" : "Connect"}</Button>
          </div>
        </>
      )}
    </div>
  );
}
