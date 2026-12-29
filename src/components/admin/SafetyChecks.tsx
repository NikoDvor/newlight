// Safety at a glance (Dec 28 2026, Niko · Day 1): the daily data-isolation check (no firm can see another firm's data)
// and the uptime address for Better Stack. Results from nl_isolation_runs (migration 0107).
import { useEffect, useState } from "react";
import { CheckCircle2, Copy, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;
const HEALTH = "https://irvrmkshjcyabjubihmp.supabase.co/functions/v1/health";
interface Run { ran_at: string; ok: boolean; checked_tables: number; leaks: { table: string; can: string; rows: number; as: string }[] }

export function SafetyChecks() {
  const [run, setRun] = useState<Run | null | undefined>(undefined);
  const load = () => db.from("nl_isolation_runs").select("ran_at, ok, checked_tables, leaks").order("ran_at", { ascending: false }).limit(1)
    .then(({ data }: any) => setRun(data?.[0] || null), () => setRun(null));
  useEffect(() => { load(); }, []);
  const runNow = async () => {
    const { error } = await db.rpc("nl_run_isolation_check");
    if (error) toast.error(error.message); else { toast.success("Check queued: results in about a minute"); setTimeout(load, 75_000); }
  };
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
          {run?.ok === false ? <ShieldAlert className="h-3.5 w-3.5 text-red-300" /> : <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />}Firm data isolation
        </p>
        {run === undefined ? <p className="mt-1 text-[11px] text-white/40">Loading…</p> : !run ? <p className="mt-1 text-[11px] text-white/50">Not run yet. It runs daily at 3:17 AM.</p> : (
          <>
            <p className={`mt-1 text-[11px] ${run.ok ? "text-emerald-200/80" : "text-red-300"}`}>{run.ok ? `All clear: ${run.checked_tables} tables, no firm can reach another's data` : `${run.leaks.length} problem(s) found`} · {new Date(run.ran_at).toLocaleString()}</p>
            {!run.ok && <ul className="mt-1 space-y-0.5 text-[11px] text-red-200/90">{run.leaks.slice(0, 8).map((l, i) => <li key={i}>{l.as} can {l.can} {l.rows} row(s) in {l.table}</li>)}</ul>}
          </>
        )}
        <button onClick={runNow} className="mt-2 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/75 hover:text-white">Run now</button>
      </div>
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-white"><CheckCircle2 className="h-3.5 w-3.5 text-sky-300" />Uptime address</p>
        <p className="mt-1 text-[11px] text-white/50">Give this to Better Stack (or any uptime monitor). It answers OK while the app and database are up.</p>
        <button onClick={() => { navigator.clipboard?.writeText(HEALTH); toast.success("Copied"); }} className="mt-2 inline-flex max-w-full items-center gap-1 truncate rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/75 hover:text-white"><Copy className="h-3 w-3 shrink-0" /><span className="truncate">{HEALTH}</span></button>
      </div>
    </div>
  );
}
