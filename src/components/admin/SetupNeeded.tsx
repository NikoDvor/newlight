import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Admin Dashboard (Dec 9 2026): settings that only Niko can fill in and that something already depends on.
 * Shows only what's missing, each with where to fix it; hides itself when everything is set. Sales side only.
 */
interface Gap { key: string; title: string; why: string; to: string; unsure?: boolean }
const db = supabase as any;

async function findGaps(): Promise<Gap[]> {
  const [wire, w9, agency, legal] = await Promise.all([
    db.from("nl_wire_settings").select("account_number, routing_number").eq("id", true).maybeSingle(),
    db.from("nl_contractor_settings").select("value").eq("key", "w9_upload_url").maybeSingle(),
    db.from("agency_settings").select("revenue_target").order("updated_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle(),
    db.from("nl_legal_documents").select("id", { count: "exact", head: true }).is("archived_at", null),
  ]);
  const gaps: Gap[] = [];
  // A check that fails to load is shown as "couldn't check", never silently hidden.
  const unsure = (key: string, title: string, to: string) => gaps.push({ key, title, to, unsure: true, why: "Couldn't check this right now. Open it to make sure it's set." });
  if (wire.error) unsure("wire", "Wire instructions", "/admin/packages-pricing?tab=wire");
  else if (!(wire.data?.account_number && wire.data?.routing_number))
    gaps.push({ key: "wire", title: "Wire instructions", to: "/admin/packages-pricing?tab=wire",
      why: "A client who pays by wire at Pay & Sign is told \"your rep will send the instructions\" instead of seeing them (Packages & Pricing → Wire tab)." });
  if (w9.error) unsure("w9", "Secure link for payout bank details", "/admin/contractors");
  else if (!w9.data?.value)
    gaps.push({ key: "w9", title: "Secure link for payout bank details", to: "/admin/contractors",
      why: "Salesmen have nowhere to send the bank details their commissions are paid to (W-9s go through TaxBandits)." });
  if (agency.error) unsure("target", "Revenue target", "/admin#revenue-target");
  else if (agency.data?.revenue_target == null)
    gaps.push({ key: "target", title: "Revenue target", to: "/admin#revenue-target",
      why: "The pipeline headline can't show how close the pipeline is to your goal. Set it on the Pipeline Revenue card below." });
  if (legal.error) unsure("legal", "Company documents", "/admin/legal-vault");
  else if ((legal.count ?? 0) === 0)
    gaps.push({ key: "legal", title: "Company documents", to: "/admin/legal-vault",
      why: "The Legal Vault has no company documents yet (operating agreement, EIN letter, insurance, state filings)." });
  return gaps;
}

export default function SetupNeeded() {
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [failed, setFailed] = useState(false);
  // Re-checks every minute and when you come back to the tab, so a setting you just saved drops off.
  useEffect(() => {
    const run = () => findGaps().then((g) => { setGaps(g); setFailed(false); }).catch(() => setFailed(true));
    run();
    const t = setInterval(() => { if (!document.hidden) run(); }, 120_000);
    window.addEventListener("focus", run);
    return () => { clearInterval(t); window.removeEventListener("focus", run); };
  }, []);
  if (failed && !gaps.length) return <p className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-3 text-xs text-amber-200">Couldn't check which settings are still missing. It will try again in a minute.</p>;
  if (!gaps.length) return null;
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-200">
        <AlertTriangle className="h-4 w-4" /> Priority Actions · {gaps.length} {gaps.length === 1 ? "thing" : "things"} only you can fill in
      </p>
      <ul className="divide-y divide-white/5">
        {gaps.map((g) => (
          <li key={g.key}>
            <Link to={g.to} className="flex items-center gap-3 py-2 hover:opacity-90"
              onClick={(e) => { const h = g.to.split("#")[1]; const el = h && document.getElementById(h); if (el) { e.preventDefault(); el.scrollIntoView({ behavior: "smooth", block: "center" }); } }}>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-white">{g.title}{g.unsure && <span className="text-amber-300"> · couldn't check</span>}</p>
                <p className="text-xs text-white/55">{g.why}</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-white/40" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
