// Firm texting setup (Dec 23 2026, Niko): Form 4 → Dialer → Texting toggle opens these steps. Pure — tested in src/test/firmTexting.test.ts.
// Facts from claude/research-4-calling-texting-infrastructure-2026-12-23.md: each firm is its own A2P 10DLC brand + campaign under
// NewLight as the ISV; one-time $19.50–$61 and $1.50–$10 a month, passed through at cost; 1–2 weeks of carrier vetting.
// The firm's EIN is given on the registration call, never stored in the app.

export interface TextingSetup {
  legal_name?: string; website?: string; privacy_url?: string; terms_url?: string;
  opt_in?: string; samples?: string; archive?: string; cco_ok?: boolean; volume?: "low" | "standard";
  status?: "not_started" | "requested" | "submitted" | "approved" | "rejected"; requested_at?: string; note?: string;
}
export interface TextStep { key: string; title: string; detail: string; done: boolean; who: "firm" | "newlight" | "carriers" }

const url = (s?: string) => /^https:\/\/[^\s.]+\.[^\s]+/i.test(String(s || "").trim());
export const BD_TYPES = new Set(["advisor", "hybrid"]);

export function textingSteps(firmType: string, t: TextingSetup = {}): TextStep[] {
  const bd = BD_TYPES.has(firmType);
  const samples = String(t.samples || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const st = t.status || "not_started";
  const steps: TextStep[] = [
    { key: "legal", who: "firm", title: "Exact legal business name", detail: "As it appears on the IRS letter (CP 575 or 147C). Have your EIN ready for the registration call; we don't keep it in the app.", done: String(t.legal_name || "").trim().length >= 3 },
    { key: "site", who: "firm", title: "Live website, privacy policy and terms", detail: "Three https links. The privacy policy must say phone numbers are never shared or sold for marketing; the terms must describe the texts (how often, STOP to end, HELP for help).", done: url(t.website) && url(t.privacy_url) && url(t.terms_url) },
    { key: "optin", who: "firm", title: "How people agree to texts", detail: "Where and how a contact says yes: a checkbox on your form, a reply to a text, or saying yes on a recorded call. Pool and cold leads stay call-first; texting unlocks per person only after they agree.", done: String(t.opt_in || "").trim().length >= 20 },
    { key: "samples", who: "firm", title: "2–5 sample messages", detail: "Real examples with your firm's name and \"Reply STOP to opt out\". One per line.", done: samples.length >= 2 && samples.some((x) => /stop/i.test(x)) },
    { key: "archive", who: "firm", title: bd ? "Archive connected and CCO approval" : "Where texts are archived", detail: bd ? "Broker-dealer and hybrid firms must keep every text in the firm's archive (Smarsh, Global Relay…) and the CCO must approve texting." : "Texts are business records (SEC 204-2 for RIAs). Name the archive or confirm NewLight's message log is your record.", done: String(t.archive || "").trim().length >= 3 && (!bd || !!t.cco_ok) },
    { key: "register", who: "newlight", title: "NewLight registers your brand and campaign", detail: `Your own texting registration under NewLight's account. ${t.volume === "standard" ? "Standard: about $61 once and $10 a month" : "Low volume (1–5 people texting one-to-one): about $19.50 once and $1.50 a month"}, billed at cost, plus about 1.3¢ per text.`, done: ["submitted", "approved"].includes(st) },
    { key: "vetting", who: "carriers", title: "Carrier review", detail: "Usually 1–2 weeks. If they ask for changes we'll tell you what to fix.", done: st === "approved" },
    { key: "live", who: "newlight", title: "Number assigned and texting turned on", detail: "Texting shows on a lead only after they've agreed, and STOP is honored on every text.", done: st === "approved" },
  ];
  return steps;
}
/** The firm's part is done and NewLight can register. */
export const textingFirmReady = (firmType: string, t: TextingSetup = {}) => textingSteps(firmType, t).filter((s) => s.who === "firm").every((s) => s.done);
