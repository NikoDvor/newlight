// Placements (Dec 22 2026, Recruiter accounts): every placement across the agency's candidates, with fees billed,
// starts and guarantees ending. Placements are firm_holdings rows of kind "placement": household = candidate,
// provider = hiring firm, value = base salary, premium = fee, opened_at = start date, renewal_at = guarantee end.
import { useMemo, useState } from "react";
import { useFirm } from "./firmCtx";
import { useFirmData, PageHeader, card, money, NotReady, Empty, Stat, db } from "./firmUi";
import { toast } from "sonner";

const DAY = 864e5;
export interface PlacementRow { status: string; premium_amount: number | null; opened_at?: string | null; renewal_at: string | null }
/** Totals for the header: fees, active guarantees, guarantees ending within 30 days. Pure; tested in src/test/recruiter.test.ts. */
export function placementTotals(rows: PlacementRow[], now = new Date()) {
  // Dec 30 2026: a placement that fell through no longer counts toward fees.
  const kept = rows.filter((r) => r.status !== "fell_off");
  const fees = kept.reduce((s, r) => s + (r.premium_amount || 0), 0);
  const ends = (r: PlacementRow) => (r.renewal_at ? new Date(r.renewal_at + "T00:00:00Z").getTime() - now.getTime() : null);
  const inGuarantee = rows.filter((r) => { const d = ends(r); return d != null && d >= 0 && r.status !== "fell_off"; }).length;
  const endingSoon = rows.filter((r) => { const d = ends(r); return d != null && d >= 0 && d <= 30 * DAY && r.status !== "fell_off"; }).length;
  const yearAgo = now.getTime() - 365 * DAY;
  const feesYear = kept.filter((r) => r.opened_at && new Date(r.opened_at).getTime() >= yearAgo).reduce((s, r) => s + (r.premium_amount || 0), 0);
  return { count: rows.length, fees, feesYear, inGuarantee, endingSoon, fellOff: rows.length - kept.length };
}

export default function FirmPlacements() {
  const { firm } = useFirm();
  const d = useFirmData(firm.id);
  const [q, setQ] = useState("");
  const name = (id: string) => d.households.find((h) => h.id === id)?.name || "";
  const all = useMemo(() => d.holdings.filter((h) => h.kind === "placement"), [d.holdings]);
  const rows = useMemo(() => all
    .filter((h) => !q || `${h.label} ${h.provider || ""} ${name(h.household_id)}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a: any, b: any) => String(b.opened_at || "").localeCompare(String(a.opened_at || ""))), [all, d.households, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const setStatus = async (a: any, status: string) => {
    let notes = a.notes || null;
    if (status === "fell_off") {
      const why = window.prompt("Why did it fall through? (kept in the placement's notes)") || "";
      notes = [notes, `Fell through ${new Date().toISOString().slice(0, 10)}${why.trim() ? `: ${why.trim()}` : ""}`].filter(Boolean).join("\n");
    }
    const { error } = await db.from("firm_holdings").update({ status, notes }).eq("id", a.id);
    if (error) return toast.error(error.message);
    (d as any).reload?.();
  };
  if (d.missing) return <><PageHeader title="Placements" /><NotReady /></>;
  const t = placementTotals(all as any);
  return (
    <div>
      <PageHeader title="Placements" sub="Every placement: candidate, hiring firm, role, fee, start date and guarantee end." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Placements" value={t.count} hint={`${new Set(all.map((a) => (a.provider || "").toLowerCase())).size} hiring firms`} />
        <Stat label="Fees, last 12 months" value={money(t.feesYear)} hint={`${money(t.fees)} all time`} />
        <Stat label="In guarantee" value={t.inGuarantee} hint="replacement period still running" />
        <Stat label="Guarantees ending" value={t.endingSoon} hint="in the next 30 days" />
        <Stat label="Fell through" value={t.fellOff} hint={t.count ? `${Math.round((t.fellOff / t.count) * 100)}% of placements` : "none yet"} />
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search placements" className="mb-3 w-full max-w-sm rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-white/30" />
      {rows.length === 0 ? <Empty title="No placements yet" body="Open a candidate and add a placement, or bring them in from your ATS." /> : (
        <div className={`${card} overflow-x-auto`}>
          <table className="nl-native-table w-full min-w-[720px] text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-white/45"><th className="p-3">Role</th><th className="p-3">Candidate</th><th className="p-3">Hiring firm</th><th className="p-3">Start</th><th className="p-3">Guarantee ends</th><th className="p-3 text-right">Fee</th><th className="p-3">Status</th></tr></thead>
            <tbody>
              {rows.map((a: any) => {
                const soon = a.renewal_at && new Date(a.renewal_at).getTime() - Date.now() <= 30 * DAY && new Date(a.renewal_at).getTime() >= Date.now();
                return (
                  <tr key={a.id} className="border-t border-white/5 text-white/80">
                    <td className="p-3">{a.label}</td>
                    <td className="p-3">{name(a.household_id)}</td>
                    <td className="p-3">{a.provider || "—"}</td>
                    <td className="p-3">{a.opened_at || "—"}</td>
                    <td className={`p-3 ${soon ? "text-amber-300" : ""}`}>{a.renewal_at || "—"}{soon ? " · soon" : ""}</td>
                    <td className="p-3 text-right">{money(a.premium_amount)}</td>
                    <td className="p-3">
                      {/* Dec 30 2026 (deep scan): mark a placement started, cleared or fell through; the reason goes in its notes. */}
                      <select value={a.status} onChange={(e) => setStatus(a, e.target.value)} className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-xs text-white">
                        {[["offer_accepted", "Offer accepted"], ["guarantee", "In guarantee"], ["placed", "Placed · cleared"], ["fell_off", "Fell through"]].map(([k, l]) => <option key={k} value={k} className="bg-[hsl(220,35%,12%)]">{l}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
