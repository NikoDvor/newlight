// Monthly firm report (Dec 23 2026, Niko · Phase 6): booked meetings, show rate, wins and cost per win for one
// month, from the firm's own data. Results are measured per funded account / issued policy (a win), not just per
// booked meeting. Pure; tested in src/test/firmMonthReport.test.ts.
export interface MonthEvent { starts_at: string; attendance?: string | null; lead_id?: string | null }
export interface MonthLead { id?: string; created_at: string; pipeline_stage?: string | null; updated_at?: string | null; lead_source?: string | null; signal_lane?: string | null }
export interface MonthSpend { month: string; amount: number; channel?: string }
export interface MonthReport {
  month: string; leads: number; booked: number; held: number; noShows: number; showRate: number | null;
  wins: number; spend: number; costPerMeeting: number | null; costPerWin: number | null;
  /** Recruiters: candidates placed this month (not in wins, which are hiring firms won). */
  placed?: number;
}

const inMonth = (iso: string | null | undefined, month: string) => !!iso && iso.slice(0, 7) === month;

export function monthReport(month: string, events: MonthEvent[], leads: MonthLead[], spend: MonthSpend[]): MonthReport {
  const ev = events.filter((e) => inMonth(e.starts_at, month) && !["cancelled", "rescheduled"].includes(String(e.attendance || "")));
  const held = ev.filter((e) => e.attendance === "attended").length;
  const noShows = ev.filter((e) => e.attendance === "no_show").length;
  const wonNow = leads.filter((l) => l.pipeline_stage === "won" && inMonth(l.updated_at || l.created_at, month));
  // Dec 30 2026 (Niko): a recruiter's placed candidates are counted apart from the hiring firms won.
  const placed = wonNow.filter((l) => l.signal_lane === "candidate").length;
  const wins = wonNow.length - placed;
  const money = spend.filter((s) => s.month.slice(0, 7) === month).reduce((a, s) => a + Number(s.amount || 0), 0);
  const decided = held + noShows;
  return {
    month, leads: leads.filter((l) => inMonth(l.created_at, month)).length, booked: ev.length, held, noShows,
    showRate: decided ? held / decided : null, wins, spend: money, ...(placed ? { placed } : {}),
    costPerMeeting: money && ev.length ? money / ev.length : null, costPerWin: money && wins ? money / wins : null,
  };
}

const $ = (n: number | null) => (n == null ? "—" : `$${Math.round(n).toLocaleString("en-US")}`);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** A printable one-page report (opens in Word or a browser; Print → PDF). */
export function monthReportHtml(firm: string, r: MonthReport, winWord: string, costLabel = "Cost per win", logo: string | null = null): string {
  const rows: [string, string][] = [
    ["New leads", String(r.leads)], ["Meetings booked", String(r.booked)], ["Meetings held", String(r.held)], ["No-shows", String(r.noShows)],
    ["Show rate", r.showRate == null ? "—" : `${Math.round(r.showRate * 100)}%`], [winWord, String(r.wins)],
    ...(r.placed != null ? [["Candidates placed", String(r.placed)] as [string, string]] : []),
    ["Marketing spend", $(r.spend)], ["Cost per booked meeting", $(r.costPerMeeting)], [costLabel, $(r.costPerWin)],
  ];
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(firm)} · ${r.month}</title>
<style>body{font-family:Arial,sans-serif;max-width:640px;margin:40px auto;color:#111}h1{font-size:20px}td{padding:6px 10px;border-bottom:1px solid #ddd}td:last-child{text-align:right;font-weight:bold}p{color:#555;font-size:12px}</style></head>
<body>${logo && /^https:\/\//.test(logo) ? `<img src="${esc(logo)}" alt="" style="max-height:48px;margin-bottom:12px">` : ""}<h1>${esc(firm)}: monthly results, ${r.month}</h1><table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
<p>From the firm's own records. Spend is what the firm entered under Results. Internal use; not for public advertising without compliance review.</p></body></html>`;
}
