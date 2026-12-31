// Client success on the Client Overview (Dec 30 2026, Niko): the client's OWN results, for NewLight staff only.
// Never counted in NewLight's revenue. Rules in src/lib/clientSuccess.ts.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { successSummary, type SuccessSummary } from "@/lib/clientSuccess";
import { usd0 } from "@/lib/adSpend";

const db = supabase as any;
const box = "rounded-2xl border border-white/10 bg-white/[0.02] p-4";

export function ClientSuccessPanel({ clientId, firmType, inFirm }: { clientId: string; firmType?: string | null; inFirm?: boolean }) {
  const [s, setS] = useState<SuccessSummary | null>(null);
  const [book, setBook] = useState<{ candidates: number; firms: number; firmClients: number } | null>(null);
  const recruiter = firmType === "recruiter";
  useEffect(() => {
    if (!clientId) return;
    db.from("firm_holdings").select("premium_amount, value_amount, opened_at, renewal_at, status, created_at")
      .eq("client_id", clientId).eq("kind", "placement").limit(5000)
      .then(({ data }: any) => setS(successSummary(data || [])));
    db.from("firm_households").select("kind, status").eq("client_id", clientId).limit(10000)
      .then(({ data }: any) => {
        const r = (data || []) as { kind: string | null; status: string | null }[];
        setBook({
          candidates: r.filter((x) => x.kind === "individual").length,
          firms: r.filter((x) => x.kind === "business").length,
          firmClients: r.filter((x) => x.kind === "business" && x.status === "client").length,
        });
      });
  }, [clientId]);
  if (!recruiter) return null;
  const max = Math.max(1, ...(s?.byMonth || []).map((m) => m.fees));
  return (
    <div className={box}>
      <div className="mb-3 flex flex-wrap items-baseline gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-white/70">Their results · placement fees</p>
        {!inFirm && <span className="text-[10px] text-white/40">Their own revenue from their own records. Not NewLight revenue.</span>}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ["This month", s ? usd0(s.month) : "—", s ? `${s.monthCount} placements` : ""],
          ["This quarter", s ? usd0(s.quarter) : "—", ""],
          ["This year", s ? usd0(s.year) : "—", s ? `${s.yearCount} placements` : ""],
          ["All time", s ? usd0(s.fees) : "—", s ? `${s.count} placements · avg ${usd0(s.avgFee)}` : ""],
          ["Guarantees ending", s ? String(s.guaranteesSoon) : "—", "next 30 days"],
          ["Book", book ? `${book.firmClients} clients` : "—", book ? `${book.firms} hiring firms · ${book.candidates} candidates` : ""],
        ].map(([l, v, sub]) => (
          <div key={l} className="rounded-xl bg-white/[0.03] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">{l}</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-white">{v}</p>
            {sub && <p className="text-[11px] text-white/45">{sub}</p>}
          </div>
        ))}
      </div>
      {s && s.count > 0 && (
        <div className="mt-4 flex h-24 items-end gap-1.5" aria-label="Placement fees, last 12 months">
          {s.byMonth.map((m) => (
            <div key={m.key} className="flex flex-1 flex-col items-center gap-1" title={`${m.label}: ${usd0(m.fees)} · ${m.count} placements`}>
              <div className="w-full rounded-t bg-emerald-400/70" style={{ height: `${Math.max(2, (m.fees / max) * 72)}px` }} />
              <span className="text-[9px] text-white/40">{m.label}</span>
            </div>
          ))}
        </div>
      )}
      {s && s.count === 0 && <p className="mt-3 text-xs text-white/45">No placements yet. They show here as soon as they're added on the Placements page or a candidate's profile.</p>}
    </div>
  );
}
