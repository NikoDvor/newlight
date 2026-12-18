// Service operations (Dec 17 2026): how NewLight runs its client services, the two steps on newlightgen.com.
//   Step One · Get Found: Website, SEO, AI Visibility, Social Media.
//   Step Two · Fill the Calendar: Market Research, Ads, Landing Pages, Funnels (Dec 18 2026: Market Research moved to Step Two, Niko).
// Each client on a step gets each of its services: work moves through the service's four stages (from
// src/lib/outreachModules.ts), some work needs the client's approval (compliance), and results are entered
// once a month. The AI Growth Advisor rolls it all up per client: work late, approvals waiting, results vs goal,
// the 90-day ROI promise, payments and contract.
// Pure; tested in src/test/serviceOps.test.ts. Data: svc_client_services, svc_work_items, svc_metrics, svc_client_plan.
import { OUTREACH_MODULES } from "@/lib/outreachModules";

export type ModuleSlug = "market-research" | "website" | "seo" | "ai-visibility" | "social-media" | "ads" | "landing-pages" | "funnels";
export const MODULE_SLUGS = OUTREACH_MODULES.map((m) => m.slug) as ModuleSlug[];
export const stepOfModule = (slug: string): 1 | 2 => (OUTREACH_MODULES.find((m) => m.slug === slug)?.step === "Step Two" ? 2 : 1);
export const modulesForSteps = (steps: number[]): ModuleSlug[] => MODULE_SLUGS.filter((m) => steps.includes(stepOfModule(m)));
export const moduleTitle = (slug: string) => OUTREACH_MODULES.find((m) => m.slug === slug)?.title || slug;
export const moduleStages = (slug: string) => OUTREACH_MODULES.find((m) => m.slug === slug)?.stages.map((s) => s.title) || [];

// ── Monthly numbers ───────────────────────────────────────────────────────────────────────────────────────
export type Unit = "n" | "$" | "%";
export interface MetricDef { k: string; l: string; unit: Unit; headline?: boolean; lowerIsBetter?: boolean }
export const METRICS: Record<ModuleSlug | "overall", MetricDef[]> = {
  "market-research": [
    { k: "opportunities", l: "Opportunities found", unit: "n", headline: true },
    { k: "competitors", l: "Competitors tracked", unit: "n" },
    { k: "reports", l: "Reports delivered", unit: "n" },
  ],
  website: [
    { k: "visits", l: "Visits", unit: "n" },
    { k: "leads", l: "Leads (forms + calls)", unit: "n", headline: true },
    { k: "booked", l: "Meetings booked from the site", unit: "n" },
  ],
  seo: [
    { k: "organic_visits", l: "Search visits", unit: "n" },
    { k: "top10", l: "Keywords in the top 10", unit: "n" },
    { k: "leads", l: "Leads from search", unit: "n", headline: true },
  ],
  "ai-visibility": [
    { k: "share", l: "Share of AI answers", unit: "%", headline: true },
    { k: "prompts", l: "Prompts tracked", unit: "n" },
    { k: "citations", l: "Citations earned", unit: "n" },
  ],
  "social-media": [
    { k: "posts", l: "Posts published", unit: "n" },
    { k: "engagement", l: "Engagement rate", unit: "%" },
    { k: "leads", l: "Leads from social", unit: "n", headline: true },
  ],
  ads: [
    { k: "spend", l: "Ad spend", unit: "$" },
    { k: "clicks", l: "Clicks", unit: "n" },
    { k: "leads", l: "Leads", unit: "n" },
    { k: "booked", l: "Meetings booked", unit: "n", headline: true },
  ],
  "landing-pages": [
    { k: "visits", l: "Page visits", unit: "n" },
    { k: "leads", l: "Form fills", unit: "n", headline: true },
  ],
  funnels: [
    { k: "booked", l: "Meetings booked", unit: "n", headline: true },
    { k: "qualified", l: "Booked and qualified", unit: "n" },
    { k: "showed", l: "Showed up", unit: "n" },
  ],
  // Client-level: what the 90-day ROI promise is measured on.
  overall: [
    { k: "pipeline_value", l: "Pipeline generated", unit: "$", headline: true },
    { k: "won_value", l: "Won from our meetings", unit: "$" },
  ],
};
export const headlineMetric = (slug: string) => (METRICS as any)[slug]?.find((m: MetricDef) => m.headline) as MetricDef | undefined;

export function fmt(v: number | null | undefined, unit: Unit): string {
  if (v == null || Number.isNaN(v)) return "—";
  if (unit === "$") return `$${Math.round(v).toLocaleString("en-US")}`;
  if (unit === "%") return `${Math.round(v * 10) / 10}%`;
  return Math.round(v * 10) / 10 === Math.round(v) ? Math.round(v).toLocaleString("en-US") : String(Math.round(v * 10) / 10);
}

/** First day of the month, as stored in svc_metrics.period. */
export const monthKey = (d: Date | string) => { const x = typeof d === "string" ? new Date(d) : d; return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-01`; };
export const prevMonth = (key: string) => { const [y, m] = key.split("-").map(Number); return monthKey(new Date(y, m - 2, 1)); };
export const monthLabel = (key: string) => { const [y, m] = key.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }); };

export interface MetricRow { client_id: string; module: string; metric: string; period: string; value: number }
/** Change from last month for one number: null when either month is missing. */
export function change(rows: MetricRow[], client: string, module: string, metric: string, period: string): { now: number | null; prev: number | null; delta: number | null } {
  const get = (p: string) => rows.find((r) => r.client_id === client && r.module === module && r.metric === metric && r.period === p)?.value ?? null;
  const now = get(period), prev = get(prevMonth(period));
  return { now, prev, delta: now != null && prev != null ? now - prev : null };
}

// ── Starter work: what "Start service" puts on the board, by stage ────────────────────────────────────────
export interface Starter { stage: number; title: string; days: number; approval?: boolean; monthly?: boolean }
export const STARTER: Record<ModuleSlug, Starter[]> = {
  "market-research": [
    { stage: 0, title: "Demand by city and service: who's searching, how much", days: 7 },
    { stage: 1, title: "Competitor scan: top 5 firms, their offers, reviews and ads", days: 10 },
    { stage: 2, title: "Audience profile: who the ideal client is and what they ask", days: 14 },
    { stage: 3, title: "Focus plan: where to start first", days: 17, approval: true },
    { stage: 3, title: "Monthly competitor check", days: 30, monthly: true },
  ],
  website: [
    { stage: 0, title: "Site map and the one action each page drives", days: 5, approval: true },
    { stage: 1, title: "Page copy built around what their clients search", days: 14, approval: true },
    { stage: 1, title: "Design and build the pages, booking built in", days: 21 },
    { stage: 2, title: "Compliance review of the site", days: 24, approval: true },
    { stage: 2, title: "Connect domain, tracking and booking", days: 28 },
    { stage: 3, title: "Monthly test: a headline, form or call to action", days: 45, monthly: true },
  ],
  seo: [
    { stage: 0, title: "Technical audit: speed, indexing and errors", days: 5 },
    { stage: 0, title: "Ranking baseline for service + city keywords", days: 5 },
    { stage: 1, title: "Keyword targets, ranked by intent", days: 10, approval: true },
    { stage: 2, title: "On-page updates to the target pages", days: 21 },
    { stage: 2, title: "Google Business Profile, listings and citations", days: 21 },
    { stage: 3, title: "Monthly SEO report: rankings and traffic", days: 30, monthly: true },
  ],
  "ai-visibility": [
    { stage: 0, title: "Baseline: ask ChatGPT, Gemini and Perplexity what prospects ask", days: 5 },
    { stage: 1, title: "Gap list: where competitors are named and the client isn't", days: 10 },
    { stage: 2, title: "Structured data and answer-style FAQ content", days: 21, approval: true },
    { stage: 2, title: "Citations on sites the assistants trust", days: 28 },
    { stage: 3, title: "Monthly prompt re-run: share of answers", days: 30, monthly: true },
  ],
  "social-media": [
    { stage: 0, title: "Monthly content calendar and themes", days: 7, approval: true },
    { stage: 1, title: "Create this month's posts, graphics and short video", days: 14 },
    { stage: 2, title: "Client and compliance sign-off on the posts", days: 17, approval: true },
    { stage: 3, title: "Schedule and publish", days: 21 },
    { stage: 3, title: "Monthly social report", days: 30, monthly: true },
  ],
  ads: [
    { stage: 0, title: "Ideal client, locations and budget", days: 5, approval: true },
    { stage: 1, title: "Ad copy, images and video variations", days: 10 },
    { stage: 1, title: "Compliance review of the ads", days: 12, approval: true },
    { stage: 2, title: "Launch campaigns with tracking and spend caps", days: 14 },
    { stage: 3, title: "Shift budget to what books meetings", days: 30, monthly: true },
    { stage: 3, title: "Monthly ads report: cost per booked meeting", days: 30, monthly: true },
  ],
  "landing-pages": [
    { stage: 0, title: "The single offer the page makes", days: 5, approval: true },
    { stage: 1, title: "Draft: headline, proof, form and call to action", days: 10 },
    { stage: 2, title: "Client and compliance approval", days: 14, approval: true },
    { stage: 3, title: "Launch and A/B test the headline", days: 21 },
  ],
  funnels: [
    { stage: 0, title: "Map it: ad → page → booking form → follow-up", days: 5 },
    { stage: 1, title: "Booking form with qualifying questions", days: 10, approval: true },
    { stage: 1, title: "Confirmation, reminder and follow-up messages", days: 12, approval: true },
    { stage: 2, title: "Connect calendar, CRM and reminders", days: 14 },
    { stage: 3, title: "Monthly drop-off check at every step", days: 30, monthly: true },
  ],
};

const addDays = (iso: string, days: number) => { const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
export const todayISO = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** The rows "Start service" inserts for a client. */
export function starterItems(clientId: string, module: ModuleSlug, startedOn: string) {
  return STARTER[module].map((t, i) => ({
    client_id: clientId, module, stage: t.stage, title: t.title, due_on: addDays(startedOn, t.days), position: i,
    needs_approval: !!t.approval, recurrence: t.monthly ? "monthly" : null, status: "todo" as const,
  }));
}

// ── Work items ────────────────────────────────────────────────────────────────────────────────────────────
export type ItemStatus = "todo" | "doing" | "waiting_client" | "done";
export type Approval = "pending" | "approved" | "changes" | null;
export interface WorkItem {
  id: string; client_id: string; module: string; stage: number; title: string; details?: string | null; status: ItemStatus;
  due_on: string | null; done_at?: string | null; needs_approval: boolean; approval_status: Approval; approval_note?: string | null;
  sent_for_approval_at?: string | null; approved_at?: string | null; recurrence?: string | null; link_url?: string | null; position?: number;
  client_visible?: boolean; created_at?: string; assigned_to?: string | null; created_by?: string | null; done_by?: string | null;
}
export const STATUS_LABEL: Record<ItemStatus, string> = { todo: "To do", doing: "In progress", waiting_client: "Waiting on client", done: "Done" };

export const isOpen = (i: WorkItem) => i.status !== "done";
export const isLate = (i: WorkItem, today = todayISO()) => isOpen(i) && i.status !== "waiting_client" && !!i.due_on && i.due_on < today;
export const isDueSoon = (i: WorkItem, today = todayISO(), days = 7) => isOpen(i) && !!i.due_on && i.due_on >= today && i.due_on <= addDays(today, days);
export const awaitingClient = (i: WorkItem) => isOpen(i) && i.approval_status === "pending";
export const daysWaiting = (i: WorkItem, now = new Date()) => (i.sent_for_approval_at ? Math.floor((now.getTime() - new Date(i.sent_for_approval_at).getTime()) / 86400000) : 0);

/** Can this item be marked done? Work that needs the client's approval can't finish until they approve it. */
export function canFinish(i: WorkItem): { ok: boolean; why?: string } {
  if (i.needs_approval && i.approval_status !== "approved") return { ok: false, why: i.approval_status === "pending" ? "Waiting on the client's approval." : i.approval_status === "changes" ? "The client asked for changes: update it and send it again." : "Send it to the client for approval first." };
  return { ok: true };
}

/** The next copy of a monthly item when it's done: same work, due a month after the last due date. */
export function nextRecurring(i: WorkItem) {
  if (i.recurrence !== "monthly") return null;
  const base = i.due_on || todayISO();
  const d = new Date(`${base}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1);
  return { client_id: i.client_id, module: i.module, stage: i.stage, title: i.title, details: i.details ?? null, due_on: d.toISOString().slice(0, 10),
    needs_approval: i.needs_approval, recurrence: "monthly", status: "todo" as const, position: i.position ?? 0 };
}

/** The stage a client's service is in: the earliest stage that still has open one-off work (else the last stage). */
export function currentStage(items: WorkItem[], stages: number): number {
  const open = items.filter((i) => isOpen(i) && !i.recurrence).map((i) => i.stage);
  return open.length ? Math.min(...open) : Math.max(0, stages - 1);
}

export interface Rollup { open: number; late: number; dueSoon: number; waiting: number; waitingOld: number; doneMonth: number }
export function rollup(items: WorkItem[], now = new Date()): Rollup {
  const today = todayISO(now), month = monthKey(now);
  return {
    open: items.filter(isOpen).length,
    late: items.filter((i) => isLate(i, today)).length,
    dueSoon: items.filter((i) => isDueSoon(i, today)).length,
    waiting: items.filter(awaitingClient).length,
    waitingOld: items.filter((i) => awaitingClient(i) && daysWaiting(i, now) >= 7).length,
    doneMonth: items.filter((i) => i.status === "done" && !!i.done_at && monthKey(i.done_at) === month).length,
  };
}

// ── The 90-day ROI promise ────────────────────────────────────────────────────────────────────────────────
// newlightgen.com: the client pays the initial investment; the retainer starts once the pipeline has returned it,
// with 90 days to do it; past day 90 NewLight works free until it does.
export const GUARANTEE_DAYS = 90;
export type GuaranteeState = "not_started" | "hit" | "on_track" | "behind" | "past_90";
export interface Guarantee { state: GuaranteeState; day: number; daysLeft: number; target: number; generated: number; pct: number; label: string }
export function guarantee(a: { startedAt: string | null; target: number | null; generated: number }, now = new Date()): Guarantee {
  const target = Number(a.target || 0), generated = Number(a.generated || 0);
  const pct = target > 0 ? Math.min(999, Math.round((generated / target) * 100)) : 0;
  if (!a.startedAt || target <= 0) return { state: "not_started", day: 0, daysLeft: GUARANTEE_DAYS, target, generated, pct, label: target <= 0 ? "No initial investment on the deal" : "Clock not started" };
  const day = Math.max(0, Math.floor((now.getTime() - new Date(a.startedAt).getTime()) / 86400000));
  const daysLeft = Math.max(0, GUARANTEE_DAYS - day);
  if (generated >= target) return { state: "hit", day, daysLeft, target, generated, pct, label: `Return hit on day ${Math.min(day, 999)}: retainer can start` };
  if (day > GUARANTEE_DAYS) return { state: "past_90", day, daysLeft: 0, target, generated, pct, label: `Day ${day}: past 90 days, working free until it's hit` };
  // On pace: generated so far at least the share of 90 days gone (with the first 3 weeks to ramp up).
  const expected = day <= 21 ? 0 : target * ((day - 21) / (GUARANTEE_DAYS - 21));
  const state: GuaranteeState = generated >= expected ? "on_track" : "behind";
  return { state, day, daysLeft, target, generated, pct, label: `Day ${day} of ${GUARANTEE_DAYS} · ${pct}% of the return` };
}

// ── Contract ──────────────────────────────────────────────────────────────────────────────────────────────
/** Every package is a 12-month agreement from the day it was signed (src/lib/packages.ts). */
export function contract(signedAt: string | null, now = new Date()): { renews: string | null; daysToRenewal: number | null } {
  if (!signedAt) return { renews: null, daysToRenewal: null };
  const d = new Date(signedAt); d.setFullYear(d.getFullYear() + 1);
  return { renews: d.toISOString().slice(0, 10), daysToRenewal: Math.ceil((d.getTime() - now.getTime()) / 86400000) };
}

// ── Client service health (on top of the account health in src/lib/firmHealth.ts) ────────────────────────
export type Flag = "red" | "yellow" | "green";
export interface ServiceHealthInput {
  services: string[]; started: string[]; work: Rollup; resultsThisMonth: string[]; resultsLastMonth: string[];
  guarantee: Guarantee; activatedAt: string | null; setupOpen: number; daysToRenewal: number | null;
}
export function serviceHealth(h: ServiceHealthInput, now = new Date()): { flag: Flag; reasons: { flag: Exclude<Flag, "green">; text: string }[] } {
  const reasons: { flag: Exclude<Flag, "green">; text: string }[] = [];
  const red = (text: string) => reasons.push({ flag: "red", text });
  const yellow = (text: string) => reasons.push({ flag: "yellow", text });
  const daysLive = h.activatedAt ? (now.getTime() - new Date(h.activatedAt).getTime()) / 86400000 : 0;
  const notStarted = h.services.filter((s) => !h.started.includes(s));
  if (notStarted.length && daysLive > 3) (daysLive > 14 ? red : yellow)(`${notStarted.length} service${notStarted.length === 1 ? "" : "s"} not started: ${notStarted.map(moduleTitle).join(", ")}`);
  if (h.work.late >= 3) red(`${h.work.late} pieces of work late`); else if (h.work.late) yellow(`${h.work.late} piece${h.work.late === 1 ? "" : "s"} of work late`);
  if (h.work.waitingOld) yellow(`${h.work.waitingOld} approval${h.work.waitingOld === 1 ? "" : "s"} waiting a week or more`);
  if (h.guarantee.state === "behind") yellow(`Behind on the 90-day return (${h.guarantee.pct}%, day ${h.guarantee.day})`);
  if (h.guarantee.state === "past_90") red(`Past day 90 without the return: working free`);
  // Last month's numbers are due by the 10th.
  const missing = h.started.filter((s) => !h.resultsLastMonth.includes(s));
  if (now.getDate() > 10 && daysLive > 40 && missing.length) yellow(`Last month's results missing: ${missing.map(moduleTitle).join(", ")}`);
  if (h.setupOpen > 0 && daysLive > 21) yellow(`${h.setupOpen} setup item${h.setupOpen === 1 ? "" : "s"} still open from activation`);
  if (h.daysToRenewal != null && h.daysToRenewal <= 60 && h.daysToRenewal >= 0) yellow(`Renews in ${h.daysToRenewal} days`);
  const flag: Flag = reasons.some((r) => r.flag === "red") ? "red" : reasons.length ? "yellow" : "green";
  return { flag, reasons };
}

/** Red, then yellow, then green; worse first within a colour. */
export const FLAG_RANK: Record<Flag, number> = { red: 0, yellow: 1, green: 2 };

// ── Payments ──────────────────────────────────────────────────────────────────────────────────────────────
export interface ChargeRow { client_id: string; due_date: string; amount: number | null; status: string; label: string | null }
/** A client's payments at a glance: open charges are "scheduled" or "failed" (nl_billing_schedule). */
export function moneyFor(rows: ChargeRow[], clientId: string, today = todayISO()) {
  const open = rows.filter((r) => r.client_id === clientId && (r.status === "scheduled" || r.status === "failed")).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const late = open.filter((r) => r.status === "failed" || r.due_date.slice(0, 10) < today);
  const next = open.find((r) => r.status === "scheduled" && r.due_date.slice(0, 10) >= today) || null;
  return { next, lateCount: late.length, lateAmount: late.reduce((n, r) => n + Number(r.amount || 0), 0), failed: open.filter((r) => r.status === "failed").length };
}
