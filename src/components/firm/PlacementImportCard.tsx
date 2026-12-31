// Placement import (Dec 30 2026, Niko): a recruiter uploads past and current placements (Loxo export or his own sheet).
// Each row finds or creates the candidate (kind individual) and the hiring firm (kind business) by name, then adds a
// firm_holdings kind 'placement'. Rows already in the app (same candidate, firm, role and start) are skipped. Rules in
// src/lib/placementImport.ts.
import { useRef, useState } from "react";
import { Upload, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { parseCsv } from "@/lib/firmWorkspace";
import { PLACEMENT_FIELDS, PLACEMENT_LABEL, guessPlacementMapping, nameKey, placementKey, toPlacementRow, type PlacementField } from "@/lib/placementImport";
import { db } from "@/pages/firm/firmUi";

async function pageAll(q: () => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q().range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

export function PlacementImportCard({ firmId, userId }: { firmId: string; userId?: string }) {
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: string[][] } | null>(null);
  const [map, setMap] = useState<Partial<Record<PlacementField, string>>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ added: number; dupes: number; skipped: number; people: number; firms: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const today = new Date().toISOString().slice(0, 10);

  const read = async (f: File) => {
    const rows = parseCsv(await f.text());
    if (rows.length < 2) return toast.error("That file has no rows.");
    const [headers, ...data] = rows;
    setFile({ name: f.name, headers, rows: data.filter((r) => r.some((c) => String(c).trim())) }); setMap(guessPlacementMapping(headers)); setResult(null);
  };
  const preview = file ? file.rows.slice(0, 5).map((r) => toPlacementRow(r, file.headers, map, today)) : [];

  const run = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const rows = file.rows.map((r) => toPlacementRow(r, file.headers, map, today)).filter(Boolean) as NonNullable<ReturnType<typeof toPlacementRow>>[];
      const skipped = file.rows.length - rows.length;
      const hh = await pageAll(() => db.from("firm_households").select("id, name, kind").eq("client_id", firmId));
      const cand = new Map<string, string>(), firms = new Map<string, string>();
      hh.forEach((h: any) => (h.kind === "business" ? firms : cand).set(nameKey(h.name), h.id));
      const existing = await pageAll(() => db.from("firm_holdings").select("household_id, provider, label, opened_at").eq("client_id", firmId).eq("kind", "placement"));
      const seen = new Set(existing.map((x: any) => placementKey(x.household_id, x.provider, x.label, x.opened_at)));
      const make = async (names: string[], kind: "individual" | "business", into: Map<string, string>) => {
        const missing = [...new Map(names.filter((n) => !into.has(nameKey(n))).map((n) => [nameKey(n), n])).values()];
        for (let i = 0; i < missing.length; i += 200) {
          const { data, error } = await db.from("firm_households").insert(missing.slice(i, i + 200).map((name) => ({ client_id: firmId, name, kind, status: "client", source: "placement_import", created_by: userId }))).select("id, name");
          if (error) throw error;
          (data || []).forEach((h: any) => into.set(nameKey(h.name), h.id));
        }
        return missing.length;
      };
      const people = await make(rows.map((r) => r.candidate), "individual", cand);
      const newFirms = await make(rows.map((r) => r.hiring_firm), "business", firms);
      let dupes = 0;
      const toAdd: any[] = [];
      for (const r of rows) {
        const hid = cand.get(nameKey(r.candidate))!;
        const k = placementKey(hid, r.hiring_firm, r.role, r.start);
        if (seen.has(k)) { dupes++; continue; }
        seen.add(k);
        toAdd.push({ client_id: firmId, household_id: hid, kind: "placement", label: r.role, provider: r.hiring_firm, value_amount: r.salary, premium_amount: r.fee, opened_at: r.start, renewal_at: r.guarantee_end, status: r.status, notes: r.notes });
      }
      for (let i = 0; i < toAdd.length; i += 200) {
        const { error } = await db.from("firm_holdings").insert(toAdd.slice(i, i + 200));
        if (error) throw error;
      }
      await db.from("firm_crm_imports").insert({ client_id: firmId, provider: "placements", file_name: file.name, rows_total: file.rows.length, rows_imported: toAdd.length, rows_skipped: skipped + dupes, mapping: map, created_by: userId });
      setResult({ added: toAdd.length, dupes, skipped, people, firms: newFirms }); setFile(null);
    } catch (e: any) {
      toast.error(`Import stopped: ${e?.message || e}`);
    }
    setBusy(false);
  };

  const ok = !!(map.candidate && map.hiring_firm);
  return (
    <div className="mt-4">
      <p className="text-sm text-white/70">One row per placement: candidate, hiring firm, role, salary, your fee, start date and guarantee end. A Loxo placements export works as is. Candidates and firms not in the app yet are added. Running the same file again adds nothing twice.</p>
      <p className="text-xs font-bold uppercase tracking-wider text-white/60 mt-5">2 · Upload the CSV</p>
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ""; }} />
      <Button onClick={() => input.current?.click()} className="mt-2 bg-[hsl(211,96%,55%)]"><Upload className="h-4 w-4 mr-1" /> Choose file</Button>
      {result && (
        <p className="mt-3 text-sm text-emerald-300 flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4" />
          Added {result.added} placement{result.added === 1 ? "" : "s"}{result.people || result.firms ? ` (new: ${result.people} candidates, ${result.firms} hiring firms)` : ""}{result.dupes ? `, ${result.dupes} already in the app` : ""}{result.skipped ? `, ${result.skipped} skipped with no candidate or firm` : ""}.
        </p>
      )}
      {file && (
        <>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mt-5">3 · Match the columns · {file.rows.length} rows in {file.name}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {PLACEMENT_FIELDS.map((f) => (
              <label key={f} className="flex items-center justify-between gap-2 text-xs text-white/70">
                {PLACEMENT_LABEL[f]}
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
              <thead className="text-white/45"><tr>{["Candidate", "Hiring firm", "Role", "Fee basis", "Fee", "Start", "Guarantee ends", "Status"].map((h) => <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>)}</tr></thead>
              <tbody>{preview.map((r, i) => r ? (
                <tr key={i} className="border-t border-white/5"><td className="px-3 py-2">{r.candidate}</td><td className="px-3 py-2">{r.hiring_firm}</td><td className="px-3 py-2">{r.role}</td><td className="px-3 py-2">{r.salary ?? ""}</td><td className="px-3 py-2">{r.fee ?? ""}</td><td className="px-3 py-2">{r.start ?? ""}</td><td className="px-3 py-2">{r.guarantee_end ?? ""}</td><td className="px-3 py-2 capitalize">{r.status.replace(/_/g, " ")}</td></tr>
              ) : <tr key={i} className="border-t border-white/5"><td colSpan={8} className="px-3 py-2 text-red-300">Missing candidate or hiring firm — skipped</td></tr>)}</tbody>
            </table>
          </div>
          <Button onClick={run} disabled={busy || !ok} className="mt-3 bg-emerald-600 hover:bg-emerald-700">{busy ? "Importing…" : `Import ${file.rows.length} placements`}</Button>
        </>
      )}
    </div>
  );
}
