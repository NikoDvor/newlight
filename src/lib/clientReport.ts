/**
 * Monthly client report (Dec 17 2026): replaces the hard-coded "TechCorp" demo report. Everything here is read from
 * live data for one client and one month: entered results (svc_metrics), finished work (svc_work_items), website
 * traffic and leads (website_events, via the NewLight tracker), search rankings (seo_keywords, synced nightly from
 * Search Console), AI visibility (ai_citation_checks), the 90-day guarantee, and compliance checks run.
 * buildReport() is pure (tested in src/test/clientReport.test.ts); loadReport() fetches.
 */
import { supabase } from "@/integrations/supabase/client";
import { METRICS, monthKey, monthLabel, prevMonth, moduleTitle, guarantee, type MetricRow, type ModuleSlug, type Guarantee } from "@/lib/serviceOps";

const db = supabase as any;

export interface ReportInput {
  clientName: string; month: string; // YYYY-MM-01
  metrics: MetricRow[]; // this month + previous month (+ all "overall" rows for the guarantee)
  done: { module: string; title: string; done_at: string }[];
  events: { event_type: string; channel: string | null; created_at: string; visitor_id?: string | null; path?: string | null }[]; // this + previous month
  keywords: { keyword: string; position: number | null; previous_position: number | null; clicks: number | null }[];
  citations: { cited: boolean | null; ai_model: string | null; checked_at: string }[]; // this month
  scans: { verdict: string }[]; // compliance checks this month
  guaranteeStart: string | null; initialFee: number | null;
  services: string[];
}
export interface ReportKpi { k: string; label: string; value: number | null; prev: number | null; unit: "n" | "$" | "%"; lowerIsBetter?: boolean }
export interface Report {
  title: string; period: string; kpis: ReportKpi[];
  modules: { slug: string; title: string; rows: ReportKpi[] }[];
  channels: { channel: string; visits: number; leads: number }[];
  topKeywords: { keyword: string; position: number | null; change: number | null; clicks: number }[];
  ai: { checks: number; cited: number; share: number | null };
  work: { module: string; title: string; date: string }[];
  guarantee: Guarantee;
  compliance: { checks: number; blocked: number };
  highlights: string[];
  empty: boolean;
}

const inMonth = (iso: string, m: string) => monthKey(iso) === m;

export function buildReport(i: ReportInput): Report {
  const m = i.month, pm = prevMonth(m);
  const val = (mod: string, metric: string, p: string) => {
    const r = i.metrics.filter((x) => x.module === mod && x.metric === metric && x.period === p);
    return r.length ? r.reduce((n, x) => n + Number(x.value || 0), 0) : null;
  };
  const ev = (p: string) => i.events.filter((e) => inMonth(e.created_at, p));
  const visits = (p: string) => new Set(ev(p).filter((e) => e.event_type === "pageview").map((e) => e.visitor_id || e.created_at)).size;
  const leads = (p: string) => ev(p).filter((e) => e.event_type === "lead" || e.event_type === "form_submit").length;
  const sumAcross = (metric: string, p: string) => {
    const r = i.metrics.filter((x) => x.metric === metric && x.period === p && x.module !== "overall");
    return r.length ? r.reduce((n, x) => n + Number(x.value || 0), 0) : null;
  };
  const trackedVisits = visits(m), trackedPrev = visits(pm);
  const kpis: ReportKpi[] = [
    { k: "visits", label: "Website visitors", value: trackedVisits || val("website", "visits", m), prev: trackedPrev || val("website", "visits", pm), unit: "n" },
    // Tracked form fills when the tracker is live, otherwise the numbers the team entered (never both: no double count).
    { k: "leads", label: "Leads", value: leads(m) || sumAcross("leads", m), prev: leads(pm) || sumAcross("leads", pm), unit: "n" },
    { k: "booked", label: "Meetings booked", value: sumAcross("booked", m), prev: sumAcross("booked", pm), unit: "n" },
    { k: "pipeline", label: "Pipeline generated", value: val("overall", "pipeline_value", m), prev: val("overall", "pipeline_value", pm), unit: "$" },
    { k: "won", label: "Won from our meetings", value: val("overall", "won_value", m), prev: val("overall", "won_value", pm), unit: "$" },
  ];
  const spend = val("ads", "spend", m), booked = val("ads", "booked", m);
  if (spend && booked) kpis.push({ k: "cpb", label: "Cost per booked meeting (ads)", value: Math.round(spend / booked), prev: (() => { const s = val("ads", "spend", pm), b = val("ads", "booked", pm); return s && b ? Math.round(s / b) : null; })(), unit: "$", lowerIsBetter: true });

  const modules = i.services.filter((s) => (METRICS as any)[s]).map((s) => ({
    slug: s, title: moduleTitle(s),
    rows: ((METRICS as any)[s] as { k: string; l: string; unit: "n" | "$" | "%"; lowerIsBetter?: boolean }[]).map((d) => ({ k: d.k, label: d.l, value: val(s, d.k, m), prev: val(s, d.k, pm), unit: d.unit, lowerIsBetter: d.lowerIsBetter })),
  }));

  const chMap = new Map<string, { visits: Set<string>; leads: number }>();
  ev(m).forEach((e) => {
    const c = e.channel || "Direct";
    const x = chMap.get(c) || { visits: new Set<string>(), leads: 0 };
    if (e.event_type === "pageview") x.visits.add(e.visitor_id || e.created_at);
    if (e.event_type === "lead" || e.event_type === "form_submit") x.leads++;
    chMap.set(c, x);
  });
  const channels = [...chMap.entries()].map(([channel, x]) => ({ channel, visits: x.visits.size, leads: x.leads })).sort((a, b) => b.visits - a.visits).slice(0, 8);

  const topKeywords = i.keywords.filter((k) => k.position != null).sort((a, b) => Number(a.position) - Number(b.position)).slice(0, 10)
    .map((k) => ({ keyword: k.keyword, position: k.position, change: k.previous_position != null && k.position != null ? Number(k.previous_position) - Number(k.position) : null, clicks: Number(k.clicks || 0) }));

  const citedN = i.citations.filter((c) => c.cited).length;
  const ai = { checks: i.citations.length, cited: citedN, share: i.citations.length ? Math.round((citedN / i.citations.length) * 100) : null };
  const work = i.done.filter((d) => inMonth(d.done_at, m)).sort((a, b) => b.done_at.localeCompare(a.done_at)).map((d) => ({ module: moduleTitle(d.module), title: d.title, date: d.done_at }));
  const generated = i.metrics.filter((x) => x.module === "overall" && x.metric === "pipeline_value").reduce((n, x) => n + Number(x.value || 0), 0);
  const g = guarantee({ startedAt: i.guaranteeStart, target: i.initialFee, generated });
  const compliance = { checks: i.scans.length, blocked: i.scans.filter((s) => s.verdict === "blocked").length };

  const highlights: string[] = [];
  kpis.forEach((k) => {
    if (k.value == null || k.prev == null || k.prev === 0) return;
    const pct = Math.round(((k.value - k.prev) / k.prev) * 100);
    const good = k.lowerIsBetter ? pct < 0 : pct > 0;
    if (Math.abs(pct) >= 10 && good) highlights.push(`${k.label} ${k.lowerIsBetter ? "down" : "up"} ${Math.abs(pct)}% from last month`);
  });
  const climbers = topKeywords.filter((k) => (k.change || 0) >= 3);
  if (climbers.length) highlights.push(`${climbers.length} keyword${climbers.length === 1 ? "" : "s"} climbed 3+ places (best: "${climbers[0].keyword}", now #${climbers[0].position})`);
  if (ai.cited) highlights.push(`Named in ${ai.cited} of ${ai.checks} AI-assistant answers checked`);
  if (work.length) highlights.push(`${work.length} piece${work.length === 1 ? "" : "s"} of work finished`);
  if (g.state === "hit") highlights.push("90-day return reached");

  const empty = kpis.every((k) => k.value == null) && !work.length && !channels.length && !topKeywords.length && !ai.checks;
  return { title: `${i.clientName} · ${monthLabel(m)}`, period: monthLabel(m), kpis, modules, channels, topKeywords, ai, work, guarantee: g, compliance, highlights, empty };
}

/** Loads everything for one client and month. */
export async function loadReport(o: { clientId: string; clientName: string; month: string; services: string[]; guaranteeStart: string | null; initialFee: number | null }): Promise<Report> {
  const pm = prevMonth(o.month);
  const [y, mm] = o.month.split("-").map(Number);
  const end = new Date(y, mm, 1).toISOString(), start = new Date(y, mm - 2, 1).toISOString(), mStart = new Date(y, mm - 1, 1).toISOString();
  const [met, overall, done, ev, kw, cit, scans] = await Promise.all([
    db.from("svc_metrics").select("client_id, module, metric, period, value").eq("client_id", o.clientId).in("period", [o.month, pm]),
    db.from("svc_metrics").select("client_id, module, metric, period, value").eq("client_id", o.clientId).eq("module", "overall"),
    db.from("svc_work_items").select("module, title, done_at").eq("client_id", o.clientId).eq("status", "done").gte("done_at", mStart).lt("done_at", end),
    db.from("website_events").select("event_type, channel, created_at, visitor_id").eq("client_id", o.clientId).gte("created_at", start).lt("created_at", end).limit(20000),
    db.from("seo_keywords").select("keyword, position, previous_position, clicks").eq("client_id", o.clientId).limit(500),
    db.from("ai_citation_checks").select("cited, ai_model, checked_at").eq("client_id", o.clientId).gte("checked_at", mStart).lt("checked_at", end),
    db.from("compliance_scan_log").select("verdict").eq("client_id", o.clientId).gte("created_at", mStart).lt("created_at", end),
  ]);
  const metrics = [...(met.data || []), ...((overall.data || []) as any[]).filter((r: any) => r.period !== o.month && r.period !== pm)];
  return buildReport({
    clientName: o.clientName, month: o.month, metrics, done: done.data || [], events: ev.data || [], keywords: kw.data || [],
    citations: cit.data || [], scans: scans.data || [], guaranteeStart: o.guaranteeStart, initialFee: o.initialFee, services: o.services as ModuleSlug[],
  });
}

/** Plain-text version for an email to the client. */
export function reportEmailText(r: Report): string {
  const f = (k: ReportKpi) => k.value == null ? "—" : k.unit === "$" ? `$${Math.round(k.value).toLocaleString()}` : k.unit === "%" ? `${k.value}%` : k.value.toLocaleString();
  const L = [`Your ${r.period} results`, ""];
  r.kpis.forEach((k) => L.push(`${k.label}: ${f(k)}${k.prev != null && k.value != null ? ` (last month ${k.unit === "$" ? `$${Math.round(k.prev).toLocaleString()}` : k.prev.toLocaleString()})` : ""}`));
  if (r.highlights.length) { L.push("", "Highlights:"); r.highlights.forEach((h) => L.push(`• ${h}`)); }
  if (r.work.length) { L.push("", "Work finished this month:"); r.work.slice(0, 12).forEach((w) => L.push(`• ${w.title} (${w.module})`)); }
  L.push("", `90-day return: ${r.guarantee.label}`);
  return L.join("\n");
}
