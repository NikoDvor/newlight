// Training guide setup + objections bank (Dec 31 2026, Niko). Pure; tested in src/test/trainingGuide.test.ts.
// The guide's progress is firm_templates kind 'training_guide'; objections are firm_training_items kind 'objection'
// (title = what they say, content = your answer, meta = { side, scenario }). Training never blocks calling or any page.
export type Side = "firm" | "advisor";
export interface GuideState { reviewed?: string[]; steps?: { positions?: boolean; video?: boolean; scripts?: boolean }; video_url?: string | null; ready_at?: string | null; ready_by?: string | null }
export interface GuideItem { id: string; title: string; kind: string; content?: string | null; meta?: { side?: Side; scenario?: string | null } | null }

export const GUIDE_STEPS = [
  { k: "review", title: "Review each training item", help: "Read each starter item and change anything so it says what you'd say. Tick \"Looks right\" on each one." },
  { k: "scripts", title: "Add your scripts and objection answers", help: "Write how you open a call with a hiring firm and with an advisor, and add the objections you hear from each side with your answer." },
  { k: "positions", title: "Choose who each item is for", help: "Pick the positions that need each item. Nothing picked means everyone on the team." },
  { k: "video", title: "Add a short walkthrough video (optional)", help: "Record a few minutes in Zoom or Loom showing how you run a call, and paste the link. Or skip this step." },
  { k: "ready", title: "Mark the guide ready for your team", help: "Your team sees the finished guide on the Training page. You can keep editing it afterwards." },
] as const;
export type StepKey = (typeof GUIDE_STEPS)[number]["k"];

export const isObjection = (i: { kind: string }) => i.kind === "objection";
export const trainingOnly = <T extends { kind: string }>(items: T[]) => items.filter((i) => !isObjection(i));

/** Which steps are done, from saved data. */
export function guideSteps(state: GuideState | null | undefined, items: GuideItem[], recruiter: boolean): Record<StepKey, boolean> {
  const s = state || {};
  const train = trainingOnly(items);
  const reviewed = new Set(s.reviewed || []);
  const objs = items.filter((i) => isObjection(i) && String(i.content || "").trim());
  const scriptsDone = recruiter
    ? objs.some((o) => o.meta?.side === "firm") && objs.some((o) => o.meta?.side === "advisor")
    : objs.length > 0;
  return {
    review: train.length > 0 && train.every((i) => reviewed.has(i.id)),
    scripts: scriptsDone || !!s.steps?.scripts,
    positions: !!s.steps?.positions,
    video: !!s.steps?.video || !!s.video_url,
    ready: !!s.ready_at,
  };
}
export function guideProgress(steps: Record<StepKey, boolean>) {
  const done = GUIDE_STEPS.filter((x) => steps[x.k]).length;
  const next = GUIDE_STEPS.find((x) => !steps[x.k])?.k || null;
  return { done, total: GUIDE_STEPS.length, next };
}

/** The practice prospect that matches an objection, if one exists (recruiter scenarios in practiceRules.ts). */
export function matchScenario(text: string, side: Side): string | null {
  const t = text.toLowerCase();
  if (side === "firm") {
    if (/front desk|gatekeeper|don'?t take (those|recruiter) calls|not available|send an email/.test(t)) return "rec_gatekeeper";
    if (/fee|price|cost|expensive|percent|%|profiles? first|send (me )?(some )?(resumes|profiles)/.test(t)) return "rec_firm_fee";
  } else {
    if (/book|clients? (won'?t|wouldn'?t|will not) (follow|come|move)|non.?solicit|protocol|transition/.test(t)) return "rec_book_worry";
    if (/happy|not looking|i'?m good|staying|like (it|my firm)/.test(t)) return "rec_happy_advisor";
    if (/front desk|assistant|gatekeeper/.test(t)) return "rec_gatekeeper";
  }
  if (/not interested|no thanks|take me off|stop calling/.test(t)) return "not_interested";
  return null;
}
export const SIDE_LABEL: Record<Side, string> = { firm: "Hiring firm", advisor: "Advisor" };

/** Flashcard order: unseen first, then the rest, filtered by side. Stable for a given seed. */
export function deck<T extends GuideItem>(items: T[], side: Side | "all", seed = 1): T[] {
  const objs = items.filter((i) => isObjection(i) && String(i.content || "").trim() && (side === "all" || i.meta?.side === side));
  let x = seed || 1;
  const rnd = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
  return objs.map((o) => ({ o, r: rnd() })).sort((a, b) => a.r - b.r).map((p) => p.o);
}
