// Firm call scripts (Dec 23 2026, Niko): a firm's salespeople call people (households) more than businesses, so their
// Script button opens these, not NewLight's gatekeeper/owner chapter. Openings and voicemails are starters per firm
// type; questions, objections and answers come from the firm's own templates (firm_templates, editable in Training →
// Your process). Pure — tested in src/test/firmScripts.test.ts. Plain wording: no rates, returns, guarantees or
// product names (claude/research report "Compliant-Wording Playbook", Dec 2026).

export interface ScriptTab { key: string; label: string; lines: string[] }
export const MEDICARE_DISCLAIMER = "We do not offer every plan available in your area. Currently we represent [#] organizations which offer [#] products in your area. Please contact Medicare.gov or 1-800-MEDICARE to get information on all of your options.";

const OPENINGS: Record<string, { inbound: string[]; outbound: string[]; voicemail: string[] }> = {
  ria: {
    inbound: [
      "Hi [first name], this is [your name] with [firm]. You reached out about [their topic] — is now still a good time?",
      "Thanks for getting in touch. So I'm useful, what made you reach out now?",
      "How we work, in one line: we're paid a fee by you, not by any product, and we start with a plan. Would a 20-minute intro call make sense?",
    ],
    outbound: [
      "Hi [first name], this is [your name] with [firm] here in [city]. I'll be brief — is this an OK moment?",
      "We help [families / business owners] in [city] make sense of retirement, taxes and investments. I'm calling to see if a short intro conversation would be useful.",
      "If not now, may I send you something to read and check back later?",
    ],
    voicemail: ["Hi [first name], [your name] with [firm]. Following up on your note about [their topic]. I'll try you again, or reach me at [number]. Thanks."],
  },
  advisor: {
    inbound: [
      "Hi [first name], this is [your name], a registered representative with [firm]. You asked about [their topic] — still a good time?",
      "What prompted you to reach out?",
      "A good next step is a short call where I learn what you have in mind. Would [day] or [day] work?",
    ],
    outbound: [
      "Hi [first name], [your name] with [firm]. Is this an OK moment for one quick question?",
      "I'm hosting a short educational session on [topic] on [date]. Would you like me to save you a seat?",
      "Would you prefer I send you our guide on [topic] instead?",
    ],
    voicemail: ["Hi [first name], [your name] with [firm]. Returning your request about [their topic]. You can reach me at [number]. Thanks."],
  },
  hybrid: {
    inbound: [
      "Hi [first name], this is [your name] with [firm]. You reached out about [their topic] — is now a good time?",
      "What's on your mind that made you reach out?",
      "I'll always tell you upfront how I'm paid for anything I suggest. Would a short intro call this week work?",
    ],
    outbound: [
      "Hi [first name], [your name] with [firm]. I'll keep this short — is now OK?",
      "We're holding a free educational workshop on [topic]. Would you like a seat?",
      "Or I can send our guide on [topic]. Which would you prefer?",
    ],
    voicemail: ["Hi [first name], [your name] with [firm] following up on [their topic]. Call me back at [number] when it's convenient."],
  },
  insurance: {
    inbound: [
      "Hi [first name], this is [your name], a licensed agent with [firm]. You asked about [coverage] — is now a good time?",
      "To point you the right way: is this for you, or someone in your family?",
      "Would you like to set a short appointment to go through options together?",
      "Medicare calls: read the disclaimer before discussing any plan, and fill the Scope of Appointment first.",
    ],
    outbound: [
      "Hi [first name], [your name], a licensed agent with [firm]. Is now an OK moment?",
      "I help families in [city] with life insurance and annuities. Would a quick review of what you have be useful?",
      "No Medicare calls unless they asked to be contacted.",
    ],
    voicemail: ["Hi [first name], [your name] with [firm] returning your request about [coverage]. Reach me at [number]. Thanks."],
  },
  recruiter: {
    inbound: [
      "Hi [first name], [your name] with [firm]. Thanks for getting back to me — is now a good time?",
      "What roles are you trying to fill right now?",
      "Would a 30-minute intake call this week work so I can start sending people?",
    ],
    outbound: [
      "Hi [first name], [your name] with [firm]. I saw you're hiring a [role] — is that still open?",
      "We place [role]s with firms like yours. Who's handling that search today?",
      "Would a short call to hear what you need make sense?",
    ],
    voicemail: ["Hi [first name], [your name] with [firm] about your open [role]. I have a couple of people worth a look — call me at [number]."],
  },
};

const FRONT_DESK = [
  "Hi, this is [your name] with [firm]. Who handles the company's retirement plan or employee benefits?",
  "Thanks. Is [name] in today, or is there a better time to reach them?",
  "Could I leave a short message? It's about the company's [401(k) / benefits], not a sale over the phone.",
];
const NO_FRONT_DESK = "Most of your calls go straight to the person, so there's usually no front desk to get past. Use Front desk only for business leads (plan sponsors, employers).";

/** The tabs a firm's salesperson sees. `business` adds the front-desk tab for business leads. */
export function firmScriptTabs(firmType: string, t: { booking_questions?: string[]; objections?: string[]; scripts?: string[] }, business: boolean): ScriptTab[] {
  const o = OPENINGS[firmType] || OPENINGS.ria;
  const tabs: ScriptTab[] = [
    { key: "inbound", label: "They asked", lines: o.inbound },
    { key: "outbound", label: "First call", lines: o.outbound },
    { key: "questions", label: "Questions", lines: t.booking_questions?.length ? t.booking_questions : ["What made you reach out now?", "What would you like help with first?"] },
    { key: "objections", label: "Objections", lines: pairObjections(t.objections || [], t.scripts || []) },
    { key: "voicemail", label: "Voicemail", lines: o.voicemail },
  ];
  if (firmType === "insurance") tabs.push({ key: "medicare", label: "Medicare", lines: ["Read before talking about any plan:", MEDICARE_DISCLAIMER, "Then confirm the Scope of Appointment is on file."] });
  if (business) tabs.splice(2, 0, { key: "front", label: "Front desk", lines: FRONT_DESK });
  return tabs;
}
export const frontDeskNote = NO_FRONT_DESK;

/** "Objection: answer" — answers are matched to objections by the first word they share, else listed after. */
export function pairObjections(objections: string[], scripts: string[]): string[] {
  const used = new Set<number>();
  const out = objections.map((ob) => {
    const key = ob.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const i = scripts.findIndex((s, j) => !used.has(j) && key.some((w) => s.toLowerCase().split(":")[0].includes(w)));
    if (i >= 0) { used.add(i); return `${ob} → ${scripts[i].replace(/^[^:]+:\s*/, "")}`; }
    return ob;
  });
  scripts.forEach((s, j) => { if (!used.has(j)) out.push(s); });
  return out;
}

// ── The firm's own script (Dec 30 2026, Niko) ───────────────────────────────────────────────────────────────────
/** firm_templates kind 'call_script': lines per tab, written in Dialer → Script → Edit script. */
export interface OwnScript { main?: string[]; outbound?: string[]; inbound?: string[]; questions?: string[]; objections?: string[]; voicemail?: string[] }
export const OWN_SCRIPT_FIELDS: { key: keyof OwnScript; label: string; hint: string }[] = [
  { key: "main", label: "My script", hint: "Your whole script, one step per line. It opens first." },
  { key: "outbound", label: "First call", hint: "What you say on a cold call, one line per step." },
  { key: "inbound", label: "They asked", hint: "When they reached out or are calling you back." },
  { key: "questions", label: "Questions", hint: "The questions you ask, one per line." },
  { key: "objections", label: "Objections", hint: "One per line: the objection → your answer." },
  { key: "voicemail", label: "Voicemail", hint: "The voicemail you leave." },
];
export const cleanLines = (t: string): string[] => t.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 80).map((l) => l.slice(0, 600));
/** The firm's own lines replace the starters tab by tab; "My script" is added first when written. Empty tabs keep the starters. */
export function withOwnScript(tabs: ScriptTab[], own: OwnScript | null | undefined): ScriptTab[] {
  if (!own) return tabs;
  const out = tabs.map((t) => {
    const lines = own[t.key as keyof OwnScript];
    return Array.isArray(lines) && lines.length ? { ...t, lines } : t;
  });
  if (own.main?.length) out.unshift({ key: "main", label: "My script", lines: own.main });
  return out;
}


/** Dec 31 2026 (Niko): fill the blanks a rep would otherwise type on every call: their booking link, name and firm.
 *  Blanks with no value stay as written so the rep still sees what to say. Pure; tested in src/test/firmScripts.test.ts. */
export function fillScriptBlanks(text: string, v: { booking?: string | null; me?: string | null; firm?: string | null; phone?: string | null }): string {
  let out = text;
  if (v.booking) out = out.replace(/\[booking link\]/gi, v.booking);
  if (v.me) out = out.replace(/\[your name\]/gi, v.me);
  if (v.firm) out = out.replace(/\[firm name\]/gi, v.firm).replace(/\b(with|from|at|here at) \[firm\]/gi, `$1 ${v.firm}`);
  if (v.phone) out = out.replace(/\[(your )?(phone |call-?back )?number\]/gi, v.phone);
  return out;
}
