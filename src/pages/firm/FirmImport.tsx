import { useRef, useState } from "react";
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
  const [side, setSide] = useState<"individual" | "business">("individual");
  const fields = IMPORT_FIELDS.filter((f) => !(recruiter && f === "birth_date"));
  const { user } = useWorkspace();
  const [provider, setProvider] = useState("redtail");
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
            {([["individual", "Candidates"], ["business", "Hiring firms"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setSide(k)} className={`rounded-lg border px-3 py-1.5 text-xs ${side === k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,70%,22%,.9)] text-white" : "border-white/10 text-white/60"}`}>Import as {l}</button>
            ))}
          </div>
        )}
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
      </div>
      <p className="mt-3 text-[11px] text-white/35">Live two-way sync with Redtail, Wealthbox and Salesforce comes later. Import by file works with any CRM today.</p>
    </div>
  );
}
