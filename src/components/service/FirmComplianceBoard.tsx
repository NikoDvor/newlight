// Every firm's compliance on admin AI Growth Advisor → Compliance (Dec 26 2026, Niko). Rules: src/lib/firmComplianceBoard.ts.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { firmSteps } from "@/lib/firmAdminNav";
import { complianceSummary, type ComplianceSummary } from "@/lib/firmComplianceBoard";

const db = supabase as any;
interface Row { id: string; name: string; demo: boolean; s: ComplianceSummary; texting: string | null }

export function FirmComplianceBoard() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [demos, setDemos] = useState(false);
  const [ver, setVer] = useState(0);
  useLiveRefresh(() => setVer((v) => v + 1), ["firm_marketing_approvals"], { debounceMs: 5000, fallbackMs: 600_000 });
  useEffect(() => {
    (async () => {
      const { data: firms } = await db.from("clients").select("id, business_name, firm_type, service_package, is_demo, status").not("firm_type", "is", null).neq("firm_type", "agency").neq("status", "archived");
      const ids = (firms || []).map((f: any) => f.id);
      if (!ids.length) { setRows([]); return; }
      const [{ data: ap }, { data: cs }] = await Promise.all([
        db.from("firm_marketing_approvals").select("client_id, status, compliance_verdict, submitted_at, archived").in("client_id", ids).limit(50000),
        db.from("firm_compliance_settings").select("client_id, dnc_registry_checked_on, a2p_status, dialer_settings, disclosures, firm_crd").in("client_id", ids),
      ]);
      setRows((firms || []).map((f: any) => {
        const c: any = (cs || []).find((x: any) => x.client_id === f.id) || {};
        const texting = c.dialer_settings?.texting?.status || c.a2p_status || null;
        const s = complianceSummary({ firmType: f.firm_type, approvals: (ap || []).filter((a: any) => a.client_id === f.id), dncCheckedOn: c.dnc_registry_checked_on || null,
          texting, disclosures: !!String(c.disclosures || "").trim(), crd: c.firm_crd || null, hasCalling: firmSteps(null, f.service_package).includes(3) });
        return { id: f.id, name: f.business_name, demo: !!f.is_demo, s, texting };
      }).sort((a: Row, b: Row) => b.s.issues.filter((i) => i.level === "red").length - a.s.issues.filter((i) => i.level === "red").length || b.s.issues.length - a.s.issues.length || a.name.localeCompare(b.name)));
    })();
  }, [ver]);
  const open = (id: string, to: string) => { try { sessionStorage.setItem("nl-firm-last", id); } catch { /* storage off */ } navigate(`/firm/${to}`); };
  const shown = (rows || []).filter((r) => demos || !r.demo);
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70"><ShieldCheck className="h-3.5 w-3.5 text-[hsl(197,92%,68%)]" />Every firm's compliance</p>
        <span className="text-[10px] text-white/40">Approval queues, Do Not Call checks, texting, disclosures</span>
        <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-white/50"><input type="checkbox" checked={demos} onChange={(e) => setDemos(e.target.checked)} />Show demos</label>
      </div>
      {!rows ? <p className="py-3 text-center text-xs text-white/40">Loading…</p> : !shown.length ? <p className="py-3 text-center text-xs text-white/45">No live firm accounts yet.</p> : (
        <div className="divide-y divide-white/5">
          {shown.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start gap-3 py-2">
              <div className="w-48 min-w-0 shrink-0"><p className="truncate text-sm font-semibold text-white">{r.name}{r.demo && <span className="ml-1.5 text-[10px] font-normal text-white/40">demo</span>}</p>
                <p className="text-[10px] text-white/40">{r.s.waiting} waiting · {r.s.changes} changes · DNC {r.s.dncDays == null ? "never" : `${r.s.dncDays}d ago`}{r.texting ? ` · texting ${r.texting.replace(/_/g, " ")}` : ""}</p></div>
              <div className="min-w-0 flex-1 space-y-0.5">
                {r.s.issues.length ? r.s.issues.map((i) => (
                  <button key={i.text} onClick={() => open(r.id, i.to)} className={`flex items-center gap-1.5 text-left text-xs hover:underline ${i.level === "red" ? "text-red-300" : "text-amber-200"}`}><AlertTriangle className="h-3 w-3 shrink-0" />{i.text}</button>
                )) : <p className="flex items-center gap-1.5 text-xs text-emerald-300/80"><CheckCircle2 className="h-3 w-3" />All clear</p>}
              </div>
              <button onClick={() => open(r.id, "compliance/approvals")} className="shrink-0 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-white/70 hover:text-white">Open compliance</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
