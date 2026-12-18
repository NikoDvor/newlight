/**
 * Weekly client reports and the editable report file (Dec 18 2026, Niko).
 * The app builds each client's report draft from live data automatically: weekly (Monday–Sunday), and monthly, which
 * is the month's report plus one section per week of that month. "Download draft" gives an editable Word file (HTML-
 * based .doc: opens in Word, Google Docs and Claude). Jordan edits it, uploads the final file (PDF or Word), presents
 * it in the meeting and sends it from the app (client-report-send attaches the uploaded file).
 * buildWeekly / weeksOfMonth / reportDoc are pure (tested in src/test/periodReport.test.ts).
 */
import { supabase } from "@/integrations/supabase/client";
import { moduleTitle } from "@/lib/serviceOps";
import type { Report, ReportKpi } from "@/lib/clientReport";

const db = supabase as any;
export type ReportKind = "weekly" | "monthly";

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const at = (day: string) => new Date(`${day}T00:00:00`);
const plus = (day: string, n: number) => { const d = at(day); d.setDate(d.getDate() + n); return ymd(d); };
const fmtDay = (day: string) => at(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export interface Week { start: string; end: string; label: string } // end exclusive (next Monday)
export const mondayOf = (day: string) => { const d = at(day); const back = (d.getDay() + 6) % 7; d.setDate(d.getDate() - back); return ymd(d); };
export const weekOf = (start: string): Week => ({ start, end: plus(start, 7), label: `Week of ${fmtDay(start)} – ${fmtDay(plus(start, 6))}` });
/** The last n finished weeks, newest first. */
export function lastWeeks(n: number, today = ymd(new Date())): Week[] {
  const out: Week[] = []; let s = plus(mondayOf(today), -7);
  for (let i = 0; i < n; i++) { out.push(weekOf(s)); s = plus(s, -7); }
  return out;
}
/** Weeks (Monday starts) that overlap a month ("YYYY-MM-01"), clipped to the month. */
export function weeksOfMonth(month: string): Week[] {
  const first = month.slice(0, 10), next = (() => { const d = at(first); d.setMonth(d.getMonth() + 1); return ymd(d); })();
  const out: Week[] = [];
  for (let s = mondayOf(first); s < next; s = plus(s, 7)) {
    const a = s < first ? first : s, b = plus(s, 7) > next ? next : plus(s, 7);
    out.push({ start: a, end: b, label: `${fmtDay(a)} – ${fmtDay(plus(b, -1))}` });
  }
  return out;
}

export interface WeekInput {
  clientName: string; week: Week;
  events: { event_type: string; channel: string | null; created_at: string; visitor_id?: string | null }[]; // this + previous week
  done: { module: string; title: string; done_at: string }[];
  citations: { cited: boolean | null; checked_at: string }[];
  scans: { verdict: string; created_at?: string }[];
}
export interface WeekReport {
  title: string; period: string; kpis: ReportKpi[];
  channels: { channel: string; visits: number; leads: number }[];
  work: { module: string; title: string; date: string }[];
  highlights: string[]; empty: boolean;
}

export function buildWeekly(i: WeekInput): WeekReport {
  const { start, end } = i.week, ps = plus(start, -7);
  const inW = (iso: string, a: string, b: string) => { const d = ymd(new Date(iso)); return d >= a && d < b; };
  const ev = (a: string, b: string) => i.events.filter((e) => inW(e.created_at, a, b));
  const visits = (a: string, b: string) => new Set(ev(a, b).filter((e) => e.event_type === "pageview").map((e) => e.visitor_id || e.created_at)).size;
  const leads = (a: string, b: string) => ev(a, b).filter((e) => e.event_type === "lead" || e.event_type === "form_submit").length;
  const work = i.done.filter((d) => inW(d.done_at, start, end)).sort((a, b) => b.done_at.localeCompare(a.done_at)).map((d) => ({ module: moduleTitle(d.module), title: d.title, date: d.done_at }));
  const workPrev = i.done.filter((d) => inW(d.done_at, ps, start)).length;
  const cit = i.citations.filter((c) => inW(c.checked_at, start, end));
  const kpis: ReportKpi[] = [
    { k: "visits", label: "Website visitors", value: visits(start, end), prev: visits(ps, start), unit: "n" },
    { k: "leads", label: "Leads", value: leads(start, end), prev: leads(ps, start), unit: "n" },
    { k: "work", label: "Work finished", value: work.length, prev: workPrev, unit: "n" },
  ];
  if (cit.length) kpis.push({ k: "ai", label: "AI answers naming you", value: cit.filter((c) => c.cited).length, prev: null, unit: "n" });
  const ch = new Map<string, { v: Set<string>; l: number }>();
  for (const e of ev(start, end)) {
    const c = e.channel || "Direct"; const x = ch.get(c) || { v: new Set<string>(), l: 0 };
    if (e.event_type === "pageview") x.v.add(e.visitor_id || e.created_at);
    if (e.event_type === "lead" || e.event_type === "form_submit") x.l++;
    ch.set(c, x);
  }
  const channels = [...ch.entries()].map(([channel, x]) => ({ channel, visits: x.v.size, leads: x.l })).sort((a, b) => b.visits - a.visits).slice(0, 6);
  const highlights: string[] = [];
  for (const k of kpis) if (k.value != null && k.prev) { const p = Math.round(((k.value - k.prev) / k.prev) * 100); if (p >= 10) highlights.push(`${k.label} up ${p}% on the week before`); }
  if (work.length) highlights.push(`${work.length} piece${work.length === 1 ? "" : "s"} of work finished`);
  const empty = kpis.every((k) => !k.value) && !channels.length;
  return { title: `${i.clientName} · ${i.week.label}`, period: i.week.label, kpis, channels, work, highlights, empty };
}

export async function loadWeekly(o: { clientId: string; clientName: string; week: Week }): Promise<WeekReport> {
  const s = at(plus(o.week.start, -7)).toISOString(), e = at(o.week.end).toISOString(), ws = at(o.week.start).toISOString();
  const [ev, done, cit] = await Promise.all([
    db.from("website_events").select("event_type, channel, created_at, visitor_id").eq("client_id", o.clientId).gte("created_at", s).lt("created_at", e).limit(20000),
    db.from("svc_work_items").select("module, title, done_at").eq("client_id", o.clientId).eq("status", "done").gte("done_at", s).lt("done_at", e),
    db.from("ai_citation_checks").select("cited, checked_at").eq("client_id", o.clientId).gte("checked_at", ws).lt("checked_at", e),
  ]);
  return buildWeekly({ clientName: o.clientName, week: o.week, events: ev.data || [], done: done.data || [], citations: cit.data || [], scans: [] });
}

/* ---------------- the editable file ---------------- */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const val = (k: ReportKpi) => k.value == null ? "—" : k.unit === "$" ? `$${Math.round(k.value).toLocaleString("en-US")}` : k.unit === "%" ? `${k.value}%` : Math.round(k.value).toLocaleString("en-US");
const kpiTable = (ks: ReportKpi[], prevLabel: string) => `<table style="border-collapse:collapse;width:100%;margin:6pt 0 12pt">${
  ks.map((k) => `<tr><td style="border:1px solid #ccc;padding:4pt 6pt">${esc(k.label)}</td><td style="border:1px solid #ccc;padding:4pt 6pt;font-weight:bold">${val(k)}</td><td style="border:1px solid #ccc;padding:4pt 6pt;color:#666">${k.prev != null ? `${prevLabel}: ${val({ ...k, value: k.prev })}` : ""}</td></tr>`).join("")}</table>`;
const list = (xs: string[]) => xs.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<p>—</p>";

function weekSection(w: WeekReport, h = "h2") {
  return `<${h}>${esc(w.period)}</${h}>${kpiTable(w.kpis, "week before")}${w.highlights.length ? `<p><b>Highlights</b></p>${list(w.highlights)}` : ""}${
    w.work.length ? `<p><b>Work finished</b></p>${list(w.work.map((x) => `${x.title} (${x.module})`))}` : ""}${
    w.channels.length ? `<p><b>Where visitors came from</b></p>${list(w.channels.map((c) => `${c.channel}: ${c.visits} visitors, ${c.leads} leads`))}` : ""}`;
}

/** The editable report file (HTML that Word opens as a document). */
export function reportDoc(o: { kind: ReportKind; clientName: string; weekly?: WeekReport; monthly?: Report; weeks?: WeekReport[] }): string {
  const head = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(o.clientName)} report</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]--><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#111}h1{font-size:20pt}h2{font-size:14pt;margin-top:16pt}</style></head><body>`;
  let body = "";
  if (o.kind === "weekly" && o.weekly) {
    body = `<h1>${esc(o.clientName)}</h1><p style="color:#555">Weekly results · ${esc(o.weekly.period)}</p><p><i>Add a short note for the client here.</i></p>${weekSection(o.weekly)}`;
  } else if (o.monthly) {
    const r = o.monthly;
    body = `<h1>${esc(o.clientName)}</h1><p style="color:#555">Monthly results · ${esc(r.period)}</p><p><i>Add a short note for the client here.</i></p>
<h2>The month</h2>${kpiTable(r.kpis, "last month")}${r.highlights.length ? `<p><b>Highlights</b></p>${list(r.highlights)}` : ""}
<p><b>90-day return:</b> ${esc(r.guarantee.label)}</p>
${r.topKeywords.length ? `<p><b>Search rankings</b></p>${list(r.topKeywords.map((k) => `"${k.keyword}" #${k.position}${k.change ? ` (${k.change > 0 ? "+" : ""}${k.change})` : ""}`))}` : ""}
${r.ai.checks ? `<p><b>AI visibility:</b> named in ${r.ai.cited} of ${r.ai.checks} AI-assistant answers checked</p>` : ""}
${(o.weeks || []).map((w) => weekSection(w)).join("")}`;
  }
  return `${head}${body}<p style="color:#888;font-size:9pt;margin-top:24pt">Prepared by the NewLight service team.</p></body></html>`;
}

export function downloadDoc(html: string, filename: string) {
  const blob = new Blob(["\ufeff", html], { type: "application/msword" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename.endsWith(".doc") ? filename : `${filename}.doc`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
