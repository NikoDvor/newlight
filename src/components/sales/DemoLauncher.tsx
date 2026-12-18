import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MonitorPlay } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { openFirm } from "@/components/ProspectDemos";
import { DEMO_PKGS, getDemoPkg, setDemoPkg } from "@/lib/demoPackage";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import type { PackageKey } from "@/lib/packages";

/**
 * Demo (Dec 18 2026, Niko): the salesman opens the sample firm account (Enterprise UI, sample clients) for the type of
 * firm he's talking to. The package picked here (or in the Calculator) locks what that package doesn't include.
 * Sample accounts are clients rows with sales_demo = true; salesmen may view them read-only.
 */
const db = supabase as any;
interface Sample { id: string; business_name: string; firm_type: string | null }

export default function DemoLauncher() {
  const navigate = useNavigate();
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [type, setType] = useState<string>(() => { try { return localStorage.getItem("nl-demo-type") || "ria"; } catch { return "ria"; } });
  const [pkg, setPkg] = useState<PackageKey>(getDemoPkg);
  useEffect(() => {
    db.from("clients").select("id, business_name, firm_type").eq("sales_demo", true).order("business_name")
      .then(async ({ data, error }: any) => {
        if (!error) return setSamples((data || []) as Sample[]);
        // Until sales_demo exists: the Enterprise sample accounts by name (admins can read them; salesmen get access with the flag).
        const { data: d2 } = await db.from("clients").select("id, business_name, firm_type").eq("is_demo", true).eq("service_package", "enterprise").ilike("business_name", "% · Enterprise (Demo)").order("business_name");
        setSamples((d2 || []) as Sample[]);
      }, () => setSamples([]));
  }, []);
  useEffect(() => { try { localStorage.setItem("nl-demo-type", type); } catch { /* storage off */ } }, [type]);
  const types = FIRM_TYPES.filter((t) => (samples || []).some((s) => s.firm_type === t.k));
  const pick = (samples || []).find((s) => s.firm_type === type) || (samples || [])[0];

  return (
    <div className="mb-4 rounded-2xl border border-sky-400/25 p-4" style={{ background: "hsla(211,60%,14%,.6)" }}>
      <div className="flex flex-wrap items-center gap-3">
        <MonitorPlay className="h-5 w-5 text-sky-300" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-white">Open the demo account</p>
          <p className="text-xs text-white/60">The firm's own app with sample clients. It always shows Enterprise; pick a smaller package to lock what it doesn't include.</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/50">Firm</span>
        {(types.length ? types : FIRM_TYPES.filter((t) => t.k !== "agency")).map((t) => (
          <button key={t.k} type="button" onClick={() => setType(t.k)} className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${type === t.k ? "border-sky-300/60 bg-sky-400/15 text-white" : "border-white/10 text-white/60 hover:text-white"}`}>{t.l}</button>
        ))}
        <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-white/50">Package</span>
        {DEMO_PKGS.map((p) => (
          <button key={p.k} type="button" onClick={() => { setPkg(p.k); setDemoPkg(p.k); }} className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${pkg === p.k ? "border-sky-300/60 bg-sky-400/15 text-white" : "border-white/10 text-white/60 hover:text-white"}`}>{p.l}</button>
        ))}
        <button type="button" disabled={!pick} onClick={() => { if (!pick) return; try { sessionStorage.setItem("nl-firm-last", pick.id); } catch { /* storage off */ } navigate("/firm?tour=demo"); }}
          className="rounded-lg border border-sky-300/40 px-3 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-400/10 disabled:opacity-40">Demo with guided tour</button>
        <button type="button" disabled={!pick} onClick={() => pick && openFirm(navigate, pick.id)}
          className="ml-auto rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-40" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>
          {samples === null ? "Loading…" : pick ? "Open demo" : "No demo account yet"}
        </button>
      </div>
    </div>
  );
}
