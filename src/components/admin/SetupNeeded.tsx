import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Admin Dashboard (Dec 9 2026): settings that only Niko can fill in and that something already depends on.
 * Shows only what's missing, each with where to fix it; hides itself when everything is set. Sales side only.
 */
interface Gap { key: string; title: string; why: string; to: string }
const db = supabase as any;

async function findGaps(): Promise<Gap[]> {
  const [wire, w9, agency, legal] = await Promise.all([
    db.from("nl_wire_settings").select("account_number, routing_number").eq("id", true).maybeSingle(),
    db.from("nl_contractor_settings").select("value").eq("key", "w9_upload_url").maybeSingle(),
    db.from("agency_settings").select("revenue_target").limit(1).maybeSingle(),
    db.from("nl_legal_documents").select("id", { count: "exact", head: true }),
  ]);
  const gaps: Gap[] = [];
  if (!wire.error && !(wire.data?.account_number && wire.data?.routing_number))
    gaps.push({ key: "wire", title: "Wire instructions", to: "/admin/packages-pricing",
      why: "A client who pays by wire at Pay & Sign is told \"your rep will send the instructions\" instead of seeing them." });
  if (!w9.error && !w9.data?.value)
    gaps.push({ key: "w9", title: "Secure W-9 / bank-details link", to: "/admin/contractors",
      why: "Salesmen have nowhere to send their W-9 and payout bank details, so commissions can't be paid." });
  if (!agency.error && agency.data && agency.data.revenue_target == null)
    gaps.push({ key: "target", title: "Revenue target", to: "/admin",
      why: "The pipeline headline can't show how close the pipeline is to your goal. Set it on the Pipeline Revenue card below." });
  if (!legal.error && (legal.count ?? 0) === 0)
    gaps.push({ key: "legal", title: "Company documents", to: "/admin/legal-vault",
      why: "The Legal Vault has no company documents yet (operating agreement, EIN letter, insurance, state filings)." });
  return gaps;
}

export default function SetupNeeded() {
  const [gaps, setGaps] = useState<Gap[]>([]);
  useEffect(() => { findGaps().then(setGaps).catch(() => setGaps([])); }, []);
  if (!gaps.length) return null;
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-200">
        <AlertTriangle className="h-4 w-4" /> Setup needed · {gaps.length} {gaps.length === 1 ? "thing" : "things"} only you can fill in
      </p>
      <ul className="divide-y divide-white/5">
        {gaps.map((g) => (
          <li key={g.key}>
            <Link to={g.to} className="flex items-center gap-3 py-2 hover:opacity-90">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-white">{g.title}</p>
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
