// Belt walkthroughs (Dec 31 2026, Niko): click any step on AI Insights' "Today's pipeline" and get a numbered walk-through:
// who does what, in order, with a button to the page where it's done, plus "done when" and "watch out for". Explicit walks
// for firm accounts (src/lib/firmPipeline.ts); NewLight's and recruiters' belts derive theirs from each step's boxes.
// Pure; tested in src/test/beltWalks.test.ts.
import type { GStop } from "@/lib/salesPipeline";

export type WalkWho = "you" | "lead" | "app" | "admin";
export type GoKey = "paperwork" | "dialer" | "leads" | "getleads" | "calendar" | "forms" | "prospects" | "vault" | "clients" | "training" | "stats" | "sourcing";
export interface WalkStep { who: WalkWho; text: string; go?: GoKey }
export interface Walk { steps: WalkStep[]; done?: string; watch?: string }

export const WHO_LABEL: Record<WalkWho, string> = { you: "You", lead: "Prospect", app: "App (automatic)", admin: "Manager" };
const GO_LABEL: Record<GoKey, string> = {
  paperwork: "Open My Paperwork", dialer: "Open the Dialer", leads: "Open My Leads", getleads: "Get Leads", calendar: "Open my calendar", forms: "Open Forms",
  prospects: "Open Prospects", vault: "Open Meeting Vault", clients: "Open Clients", training: "Open Training", stats: "Open My Stats", sourcing: "Lead Sourcing",
};
export const goLabel = (k: GoKey) => GO_LABEL[k];

/** Where each button goes: inside a firm, on a NewLight salesman's own pages, or in NewLight's admin. */
export function goPath(k: GoKey, ctx: "firm" | "rep" | "admin"): string {
  const firm: Record<GoKey, string> = { paperwork: "/firm/my/profile", dialer: "/firm/my/dialer", leads: "/firm/my/leads", getleads: "/firm/my/get-leads", calendar: "/firm/my/calendar", forms: "/firm/sales/forms",
    prospects: "/firm/sales-pipeline", vault: "/firm/meeting-vault", clients: "/firm/clients/households", training: "/firm/training", stats: "/firm/my/my-stats", sourcing: "/firm/sales/lead-sourcing" };
  const rep: Record<GoKey, string> = { paperwork: "/employee/paperwork", dialer: "/employee/dialer", leads: "/employee/leads", getleads: "/employee/lead-sourcing", calendar: "/employee/calendar", forms: "/employee/forms-wizard",
    prospects: "/employee/leads", vault: "/employee/meeting-vault", clients: "/employee/leads", training: "/employee/training", stats: "/employee/leads", sourcing: "/employee/lead-sourcing" };
  const admin: Record<GoKey, string> = { ...rep, forms: "/admin/forms-wizard", vault: "/admin/meeting-vault", prospects: "/admin/pipeline", clients: "/admin/clients", sourcing: "/admin/lead-organization" };
  return (ctx === "firm" ? firm : ctx === "rep" ? rep : admin)[k];
}

const WHO_OF: Record<string, WalkWho> = { rep: "you", partner: "you", lead: "lead", robot: "app", admin: "admin" };
const ORDER = [/you do/i, /lead does|they do/i, /admin does/i, /automatic/i];
/** A walk built from a step's boxes: what you do, then what they do, then what the app does. Other boxes become notes. */
export function deriveWalk(stop: Pick<GStop, "boxes"> & { d?: string }): Walk {
  const steps: WalkStep[] = [];
  const notes: string[] = [];
  const boxes = [...(stop.boxes || [])];
  for (const re of ORDER) for (const b of boxes.filter((x) => re.test(x.h))) for (const [w, t] of b.items) if (t?.trim()) steps.push({ who: WHO_OF[w] || (re === ORDER[3] ? "app" : "you"), text: t });
  for (const b of boxes.filter((x) => !ORDER.some((re) => re.test(x.h)))) for (const [, t] of b.items) if (t?.trim()) notes.push(`${b.h}: ${t}`);
  if (!steps.length && stop.d) steps.push({ who: "you", text: stop.d });
  return { steps, watch: notes.length ? notes.join(" · ") : undefined };
}

/** The walk to show for a step: its own, or one derived from its boxes. */
export const walkFor = (stop: GStop & { walk?: Walk }, extra?: Record<string, Walk>): Walk =>
  (stop.walk && stop.walk.steps.length ? stop.walk : extra?.[stop.id]?.steps.length ? extra[stop.id] : deriveWalk(stop));
