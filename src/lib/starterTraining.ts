// Dec 31 2026 (Niko, after Mike's activation): every firm's Training page was empty — Activation Meeting (4) promised
// "we write your scripts, rules and yearly sign-offs" but created nothing. This turns the firm's own templates (pipeline,
// meeting types and agendas, call script, objection answers, intro questions) into required training items, plus the
// contact rules for its type. Used by Form 4 after activation and by the Training page's "Load starter training" button.
// Pure; tested in src/test/starterTraining.test.ts.
export interface StarterItem { title: string; kind: "process" | "script" | "rule" | "quiz"; content: string; required: boolean; sort: number }
type Tpl = { kind: string; content: unknown };

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : String((x as any)?.text ?? (x as any)?.label ?? ""))).filter((x) => x.trim()) : []);
const bullets = (xs: string[]) => xs.map((x) => `• ${x}`).join("\n");

const CONTACT_RULES: Record<string, string[]> = {
  common: [
    "Call only between 8am and 9pm in the prospect's time zone. The Dialer enforces it.",
    "Never call a number on the do-not-call list; mark it Do Not Call the moment someone asks.",
    "If a call is recorded, say so at the start (California requires everyone's consent).",
    "Text only people who gave consent, and honor STOP right away.",
    "No promises: no guaranteed results, returns or outcomes, and no \"best\" claims without proof.",
    "Anything public (ads, posts, emails to many people, scripts) goes through the Approval Queue first.",
  ],
  ria: ["Use the fee in plain dollars and match the Form CRS and ADV wording.", "Testimonials and reviews only with the Marketing Rule disclosures."],
  advisor: ["Say \"Financial Professional\", not \"advisor\", unless you're also an investment adviser representative.", "Scripts and templates need principal approval before use; give your name, the firm's name and that it's a sales call."],
  hybrid: ["Say which hat you're wearing (advisory or brokerage) and how you're paid in each.", "Scripts and templates need principal approval before use."],
  insurance: ["Name the insurer and say it's insurance whenever you mention a product.", "Medicare: no cold contact of any kind; scope of appointment before every appointment; the TPMO disclaimer before discussing benefits."],
  recruiter: ["Share an advisor's profile only with firms he OK'd by name.", "Never ask for or handle an advisor's client list."],
};

export function buildStarterTraining(firmType: string | null | undefined, templates: Tpl[]): StarterItem[] {
  const by = (k: string) => templates.find((t) => t.kind === k)?.content;
  const out: StarterItem[] = [];
  const add = (title: string, kind: StarterItem["kind"], content: string) => content.trim() && out.push({ title, kind, content: content.trim(), required: true, sort: out.length });

  const stages = list(by("pipeline_stages")), types = list(by("meeting_types")), agendas = list(by("meeting_agendas"));
  add("Our sales process", "process", [
    stages.length ? `Steps every lead moves through:\n${bullets(stages)}` : "",
    types.length ? `\nMeetings we hold:\n${bullets(types)}` : "",
    agendas.length ? `\nWhat happens in each meeting:\n${bullets(agendas)}` : "",
  ].join("\n"));

  const pb = by("playbook") as any;
  const steps: any[] = Array.isArray(pb?.steps) ? pb.steps : [];
  add("Call script", "script", steps.map((s) => `${s.label || s.k}: ${s.text || ""}`).filter((x) => x.trim().length > 2).join("\n\n"));

  const objs = list(by("objections")), answers = list(by("scripts"));
  add("Handling objections", "script", [
    objs.length ? `Objections you'll hear:\n${bullets(objs)}` : "",
    answers.length ? `\nApproved answers (practice these out loud, then in the Dialer's practice prospect):\n${bullets(answers)}` : "",
  ].join("\n"));

  const qs = list(by("booking_questions"));
  add("Questions to ask on the first call", "process", bullets(qs));

  const rules = [...CONTACT_RULES.common, ...(CONTACT_RULES[firmType || ""] || [])];
  add("Contact and compliance rules", "rule", bullets(rules));
  add("Know your scripts", "quiz", "Before your first call: say the opener, the reason for calling and one answer to each objection out loud to your manager or in the Dialer's practice prospect, then mark this done.");
  return out;
}

/** Items to add: starter items whose title isn't already on the firm's Training page. */
export const missingStarter = (starter: StarterItem[], existingTitles: string[]) => {
  const have = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  return starter.filter((s) => !have.has(s.title.toLowerCase()));
};
