import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { comparePeriod, type Period } from "@/lib/periods";
import type { PickerState } from "@/components/insights/PeriodPicker";
import { computeCloseRates, loadCloseRateData, trendPeriods, type CloseRates, type CRData, type Rate } from "@/lib/closeRates";

const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";
const pct = (r: Rate) => (r.pct == null ? "—" : `${Math.round(r.pct * 1000) / 10}%`);
const short = (p: Period) => {
  const s = p.start;
  const f = (o: Intl.DateTimeFormatOptions) => s.toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", ...o });
  if (p.grain === "day") return f({ month: "short", day: "numeric" });
  if (p.grain === "week") return f({ month: "short", day: "numeric" });
  if (p.grain === "quarter") return p.label;
  if (p.grain === "year") return p.label;
  return f({ month: "short", year: "2-digit" });
};

function Delta({ now, before }: { now: Rate; before?: Rate }) {
  if (!before || now.pct == null || before.pct == null) return null;
  const d = Math.round((now.pct - before.pct) * 1000) / 10;
  if (d === 0) return <span className="text-white/40"> · no change</span>;
  return <span className={d > 0 ? "text-emerald-300" : "text-red-300"}> · {d > 0 ? "+" : ""}{d} pts</span>;
}

/**
 * Statistics → Close Rates (Dec 9 2026): real close rates for the picked period (and salesman), compared with the
 * comparison period, a 12-period trend and the all-time line. Definitions live in lib/closeRates.ts.
 */
export function CloseRatesView({ pick, reps }: { pick: PickerState; reps: { id: string; name: string }[] }) {
  const [data, setData] = useState<CRData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { loadCloseRateData().then(setData).catch(() => setFailed(true)); }, []);
  const rep = pick.rep === "all" ? "" : pick.rep;
  const cmpP = comparePeriod(pick.period, pick.compare);

  const v = useMemo(() => {
    if (!data) return null;
    const allTime = { ...pick.period, grain: "all" as const, start: new Date(Date.UTC(2000, 0, 1)), end: new Date(Date.UTC(2100, 0, 1)), label: "All time" };
    return {
      now: computeCloseRates(data, pick.period, rep),
      before: cmpP ? computeCloseRates(data, cmpP, rep) : null,
      all: computeCloseRates(data, allTime, rep),
      trend: trendPeriods(pick.period).map((p) => ({ p, r: computeCloseRates(data, p, rep) })),
      byRep: reps.map((r) => ({ ...r, r: computeCloseRates(data, pick.period, r.id) })),
    };
  }, [data, pick.period, cmpP?.start.getTime(), rep, reps]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return <p className={`${card} text-center text-sm text-red-300`}>Couldn't load the close rates. Try again in a moment.</p>;
  if (!v) return <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>;
  const { now, before, all } = v;
  const noCloses = all.wins === 0;

  const tiles: { k: string; r: Rate; b?: Rate; sub: string; big?: boolean }[] = [
    { k: "Close rate · booked → won", r: now.wonOfBooked, b: before?.wonOfBooked, sub: `${now.wonOfBooked.num} won of ${now.booked} first booked in ${pick.period.label}${now.openOfBooked ? ` · ${now.openOfBooked} still open` : ""}`, big: true },
    { k: "Per meeting held", r: now.perMeeting, b: before?.perMeeting, sub: `${now.wins} won ÷ ${now.held} meetings held` },
    { k: "Show-up rate", r: now.showUp, b: before?.showUp, sub: `${now.showUp.num} attended of ${now.showUp.den} that were due` },
    { k: "Discovery → Onboarding Prep (2)", r: now.discToForm2, b: before?.discToForm2, sub: `${now.discToForm2.num} of ${now.discToForm2.den} discoveries held` },
    { k: "Onboarding Prep (2) → paid & signed", r: now.form2ToWon, b: before?.form2ToWon, sub: `${now.form2ToWon.num} of ${now.form2ToWon.den} Onboarding Preps (2)` },
  ];
  const maxBooked = Math.max(1, ...v.trend.map((x) => x.r.booked));

  return (
    <div className="space-y-4">
      {noCloses && (
        <p className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-200">
          No closed deals yet, so close rates show "—". They fill in from real meetings and paid + signed clients — nothing here is estimated.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map((x) => (
          <div key={x.k} className={`${card} ${x.big ? "lg:col-span-1 border-[hsla(211,96%,60%,.35)]" : ""}`}>
            <p className="text-[11px] uppercase tracking-wider text-white/45">{x.k}</p>
            <p className={`mt-1 font-bold tabular-nums ${x.big ? "text-3xl text-[hsl(var(--nl-sky))]" : "text-2xl text-white"}`}>{pct(x.r)}</p>
            <p className="mt-1 text-[11px] text-white/45">{x.sub}{cmpP && <Delta now={x.r} before={x.b} />}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_2fr]">
        <div className={card}>
          <p className="text-[11px] uppercase tracking-wider text-white/45">All time</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-white">{pct(all.wonOfBooked)}</p>
          <p className="text-[11px] text-white/45">{all.wonOfBooked.num} won of {all.booked} leads ever booked{all.openOfBooked ? ` · ${all.openOfBooked} still open` : ""}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div><p className="text-white/40">Per meeting</p><p className="font-semibold text-white">{pct(all.perMeeting)}</p></div>
            <div><p className="text-white/40">Show-up</p><p className="font-semibold text-white">{pct(all.showUp)}</p></div>
            <div><p className="text-white/40">Clients won</p><p className="font-semibold text-white">{all.wins}</p></div>
            <div><p className="text-white/40">Days to close (median)</p><p className="font-semibold text-white">{all.medianDays ?? "—"}</p></div>
          </div>
        </div>

        <div className={card}>
          <p className="mb-2 text-[11px] uppercase tracking-wider text-white/45">Trend · last 12 {pick.period.grain === "all" ? "months" : `${pick.period.grain}s`} · bar = leads first booked, number = close rate</p>
          <div className="flex h-36 items-end gap-1.5">
            {v.trend.map(({ p, r }) => (
              <div key={p.start.toISOString()} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${p.label}: ${r.wonOfBooked.num} won of ${r.booked} booked`}>
                <span className="text-[10px] tabular-nums text-white/70">{pct(r.wonOfBooked)}</span>
                <div className="w-full rounded-t bg-[hsla(211,96%,60%,.5)]" style={{ height: `${Math.max(r.booked ? 6 : 2, (r.booked / maxBooked) * 90)}px`, opacity: r.booked ? 1 : 0.25 }} />
                <span className="truncate text-[9.5px] text-white/40">{short(p)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {reps.length > 0 && !rep && (
        <div className={`${card} overflow-x-auto p-0`}>
          <table className="w-full text-sm">
            <thead className="text-xs text-white/40"><tr>
              <th className="p-3 text-left font-medium">Salesman · {pick.period.label}</th>
              <th className="px-3 text-right font-medium">First booked</th><th className="px-3 text-right font-medium">Won</th>
              <th className="px-3 text-right font-medium">Close rate</th><th className="px-3 text-right font-medium">Meetings held</th>
              <th className="px-3 text-right font-medium">Per meeting</th><th className="p-3 text-right font-medium">Show-up</th>
            </tr></thead>
            <tbody>
              {v.byRep.map(({ id, name, r }) => (
                <tr key={id} className="border-t border-white/5">
                  <td className="p-3 text-white">{name}</td>
                  <td className="px-3 text-right tabular-nums text-white/80">{r.booked}</td>
                  <td className="px-3 text-right tabular-nums text-white/80">{r.wonOfBooked.num}</td>
                  <td className="px-3 text-right tabular-nums font-semibold text-white">{pct(r.wonOfBooked)}</td>
                  <td className="px-3 text-right tabular-nums text-white/80">{r.held}</td>
                  <td className="px-3 text-right tabular-nums text-white/80">{pct(r.perMeeting)}</td>
                  <td className="p-3 text-right tabular-nums text-white/80">{pct(r.showUp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export type { CloseRates };
