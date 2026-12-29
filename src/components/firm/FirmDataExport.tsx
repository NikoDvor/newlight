// "Download all our data" (Dec 28 2026, Niko · Day 1). Managers (and NewLight staff inside the firm) download every
// table the firm can see as CSVs in one zip. Rules in src/lib/firmDataExport.ts. Each download is logged in the
// firm's change log (firm_data_exports) so the firm and NewLight can see who took a copy and when.
import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { EXTRA_TENANT_TABLES, getAccountScope } from "@/lib/accountScope";
import { exportTables, readme, rowsCsv } from "@/lib/firmDataExport";
import { zipFiles, type ZipFile } from "@/lib/zip";

const db = supabase as any;
const PAGE = 1000, CAP = 50_000;

export function FirmDataExport() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async () => {
    const scope = getAccountScope();
    if (!scope) return;
    setBusy("Starting…");
    const files: ZipFile[] = []; const counts: Record<string, number> = {}; const failed: string[] = [];
    try {
      const tables = exportTables(EXTRA_TENANT_TABLES);
      for (const [i, t] of tables.entries()) {
        setBusy(`Reading ${i + 1} of ${tables.length}…`);
        const rows: Record<string, unknown>[] = [];
        let ok = true;
        for (let from = 0; from < CAP; from += PAGE) {
          const { data, error } = await db.from(t).select("*").range(from, from + PAGE - 1);
          if (error) { ok = false; break; }
          rows.push(...(data || []));
          if (!data || data.length < PAGE) break;
        }
        if (!ok) { failed.push(t); continue; }
        if (!rows.length) continue;
        counts[t] = rows.length;
        files.push({ name: `${t}.csv`, data: rowsCsv(rows) });
      }
      const at = new Date();
      files.unshift({ name: "README.txt", data: readme(scope.name, at, counts, failed) });
      const blob = new Blob([zipFiles(files) as BlobPart], { type: "application/zip" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${scope.name.replace(/[^\w -]/g, "").trim() || "firm"} data ${at.toISOString().slice(0, 10)}.zip`;
      a.click(); URL.revokeObjectURL(a.href);
      await db.rpc("firm_log_data_export", { p_tables: Object.keys(counts).length, p_rows: Object.values(counts).reduce((x, y) => x + y, 0) });
      toast.success(`Downloaded ${Object.keys(counts).length} tables`);
    } catch (e: any) {
      toast.error("The export stopped", { description: e?.message || String(e) });
    } finally { setBusy(null); }
  };
  return (
    <section id="export" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-sm font-semibold text-white">Download all your data</p>
      <p className="mt-1 text-xs text-white/50">Every record your firm has here (leads, clients, calls, meetings, approvals, history) as spreadsheets in one zip file. Yours to keep, any time.</p>
      <button onClick={run} disabled={!!busy} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85 hover:bg-white/5 disabled:opacity-60">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}{busy || "Download everything (.zip)"}
      </button>
    </section>
  );
}
