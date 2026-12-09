import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { NewLightHero } from "@/components/admin/NewLightHero";
import PipelineBoard from "@/components/pipeline/PipelineBoard";
import { loadSalesmen, type Salesman } from "@/lib/salesBoard";

/**
 * Sales Tools → Deals (Dec 9 2026): every salesman's Warm / Hot / Won board (Expired behind a toggle), flagged deals
 * first. Moved here from the Dashboard's Board tab so the Dashboard stays on today. The older Deals kanban
 * (crm_deals pipeline stages) is still at /admin/deals-legacy, out of the menu.
 */
export default function AdminDeals() {
  const [reps, setReps] = useState<Salesman[]>([]);
  const [rep, setRep] = useState("");
  useEffect(() => { loadSalesmen().then(setReps).catch(() => setReps([])); }, []);
  return (
    <div className="space-y-5">
      <NewLightHero title="Deals" subtitle="Every lead from Warm to Won, by salesman. Flagged deals sort to the top." />
      <div className="flex flex-wrap items-center gap-2">
        <select value={rep} onChange={(e) => setRep(e.target.value)} className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white">
          <option value="" className="bg-[hsl(215,35%,12%)]">All salesmen</option>
          {reps.map((r) => <option key={r.user_id} value={r.user_id} className="bg-[hsl(215,35%,12%)]">{r.full_name}</option>)}
        </select>
        <Link to="/admin" className="text-xs text-white/50 hover:text-white">Today's view is on the Dashboard →</Link>
        <Link to="/admin/deals-legacy" className="text-xs text-white/50 hover:text-white">Every deal, incl. ones with no lead (proposals, agreements) →</Link>
      </div>
      <PipelineBoard scope="team" repUserId={rep || undefined} />
    </div>
  );
}
