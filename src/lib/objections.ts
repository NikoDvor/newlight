/** Objection categories (training chapter refs). Shared by the Dialer, lead profile and meeting outcomes. */
export const OBJECTION_CATEGORIES = [
  { key: "WALL", label: "WALL — Gatekeeper blocking", chapter: "5.1" },
  { key: "AUTOPILOT", label: "AUTOPILOT — 'Not interested' reflex", chapter: "5.2" },
  { key: "STALL", label: "STALL — 'Need to think about it'", chapter: "5.3" },
  { key: "VALUE_GAP", label: "VALUE GAP — Didn't see the value", chapter: "5.4" },
  { key: "COST", label: "COST — Price or budget objection", chapter: "5.5" },
  { key: "TRUST_DEFICIT", label: "TRUST DEFICIT — Bad experience / skepticism", chapter: "5.6" },
  { key: "STATUS_QUO", label: "STATUS QUO — Already has someone", chapter: "5.7" },
  { key: "PROOF_DEMAND", label: "PROOF DEMAND — Wants results first", chapter: "5.8" },
  { key: "STACKED", label: "STACKED — Multiple objections", chapter: "5.9" },
  { key: "WE_WILL_REACH_OUT", label: "WE WILL REACH OUT — Prospect said they'd reach out", chapter: "19" },
] as const;

/** Objections a prospect can raise in a meeting or conversation (no gatekeeper). */
export const MEETING_OBJECTIONS = OBJECTION_CATEGORIES.filter((c) => c.key !== "WALL" && c.key !== "STACKED");

/** Short chip label: "COST — Price or budget objection" → "Price or budget". */
export const shortObjection = (label: string) => label.split("—")[1]?.trim().replace(/ objection$/i, "") || label;
