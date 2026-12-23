import { toast } from "sonner";
import { useFirm } from "./firmCtx";
import { useFirmData, PageHeader, card, money, db, NotReady, Empty } from "./firmUi";

const STAGES = [
  { k: "quote", l: "Quote" }, { k: "application", l: "Application" }, { k: "underwriting", l: "Underwriting" },
  { k: "issued", l: "Issued" }, { k: "in_force", l: "In force" }, { k: "grace", l: "Grace period" }, { k: "lapsed", l: "Lapsed" },
];

export default function FirmPolicies() {
  const { firm } = useFirm();
  const d = useFirmData(firm.id);
  if (d.missing) return <><PageHeader title="Policies" /><NotReady /></>;
  const policies = d.holdings.filter((h) => h.kind === "policy");
  const name = (id: string) => d.households.find((h) => h.id === id)?.name || "";
  const patch = async (id: string, p: Record<string, unknown>) => {
    const { error } = await db.from("firm_holdings").update({ ...p, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) toast.error(error.message); else d.reload();
  };
  const setStatus = (id: string, status: string) => patch(id, { status });
  return (
    <div>
      <PageHeader title="Policies" sub="Every policy from quote to in force. Add policies from a client's profile." />
      {policies.length === 0 ? <Empty title="No policies yet" body="Open a client and add a policy under Policies." /> : (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:snap-none sm:px-0">
          {STAGES.map((s) => {
            const col = policies.filter((p) => (STAGES.some((x) => x.k === p.status) ? p.status : "in_force") === s.k);
            return (
              <div key={s.k} className={`${card} w-[82vw] shrink-0 snap-start p-3 sm:w-60`}>
                <div className="mb-3 flex justify-between"><p className="text-xs font-bold text-white">{s.l}</p><p className="text-[11px] text-white/45">{col.length}</p></div>
                <div className="space-y-2">
                  {col.map((p) => (
                    <div key={p.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <p className="text-sm font-semibold text-white truncate">{p.label}</p>
                      <p className="text-[11px] text-white/45 truncate">{name(p.household_id)}{p.provider ? ` · ${p.provider}` : ""}</p>
                      <p className="text-[11px] text-white/60 mt-1">{money(p.value_amount)} face{p.renewal_at ? ` · renews ${p.renewal_at}` : ""}</p>
                      <select value={p.status} onChange={(e) => setStatus(p.id, e.target.value)} className="mt-2 w-full rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[11px] text-white">
                        {STAGES.map((x) => <option key={x.k} value={x.k} className="bg-[hsl(220,35%,12%)]">{x.l}</option>)}
                      </select>
                      {/* Dec 23 2026 (Phase 4): conversion deadline and yearly beneficiary check feed Monitoring. */}
                      <label className="mt-2 block text-[10px] text-white/45">Conversion deadline
                        <input type="date" defaultValue={(p as any).conversion_by || ""} onBlur={(e) => e.target.value !== ((p as any).conversion_by || "") && patch(p.id, { conversion_by: e.target.value || null })} className="mt-0.5 w-full rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[11px] text-white" />
                      </label>
                      <button onClick={() => patch(p.id, { beneficiary_checked_at: new Date().toISOString().slice(0, 10) })} className="mt-2 w-full rounded-md border border-white/10 px-2 py-1 text-[11px] text-white/70 hover:bg-white/5">
                        {(p as any).beneficiary_checked_at ? `Beneficiaries checked ${(p as any).beneficiary_checked_at} · check again` : "Beneficiaries checked today"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
