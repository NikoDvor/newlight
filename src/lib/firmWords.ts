import { withRepWords, type RepWords } from "@/lib/firmWorkspace";
import { whiteLabel } from "@/lib/firmBrand";
// Firm accounts (Dec 16 2026): NewLight's own meeting-form names in shared sales pages ("Discovery Meeting (1) booked",
// "waiting on Pay & Sign") read as plain steps for a firm. Applied to on-screen text only (never inputs).
// NewLight Account (agency) keeps NewLight's words. Tested in src/test/firmWords.test.ts.
// Dec 17 2026: NewLight's forms are Discovery Meeting (1), Onboarding Prep (2), Pay & Sign (3), Activation Meeting (4);
// the old "Form N" names are still understood.
const RULES: [RegExp, string][] = [
  // Dec 22 2026: plurals ("Form 1s this week", "Onboarding Preps (2)", "Pay & Signs waiting").
  [/\bForm 1s\b/g, "First meetings"],
  [/\bForm 2s\b/g, "Second meetings"],
  [/\bOnboarding Preps \(2\)/g, "Second meetings"],
  [/\bPay & Signs\b/g, "Agreements"],
  [/\s*\((Form [1-4])\)/g, ""],
  [/\s*·\s*(Discovery Meeting \(1\)|Onboarding Prep \(2\)|Pay & Sign \(3\)|Activation Meeting \(4\))/g, ""],
  [/\bno Discovery Meeting \(1\)/g, "no first meeting"],
  [/\bno Onboarding Prep \(2\)/g, "no second meeting"],
  [/\bNo Onboarding Prep \(2\)/g, "No second meeting"],
  [/\bDiscovery Meeting \(1\)/g, "First meeting"],
  [/\bOnboarding Prep \(2\)/g, "Second meeting"],
  [/\bPay & Sign \(3\)/g, "Agreement"],
  [/\bActivation Meeting \(4\)/g, "Activation"],
  [/\bno Form 1\b/g, "no first meeting"],
  [/\bno Form 2\b/g, "no second meeting"],
  [/\bNo Form 2\b/g, "No second meeting"],
  [/\bForm 1\b/g, "First meeting"],
  [/\bForm 2\b/g, "Second meeting"],
  [/\bForm 3\b/g, "Agreement"],
  [/\bPay & Sign\b/g, "signed agreement"],
  [/\bpay & sign\b/g, "signed agreement"],
  [/\bthe Zoom link and reminders\b/g, "reminders"],
];

export function firmWords(text: string): string { return baseWords(text); }
function baseWords(text: string): string {
  if (!/Form [1-4]|Discovery Meeting \(1\)|Onboarding Preps? \(2\)|Activation Meeting \(4\)|Pay & Sign|pay & sign|Zoom link and/.test(text)) return text;
  let t = text;
  for (const [re, to] of RULES) t = t.replace(re, to);
  // Lower-case the step name after a word ("waiting on First meeting" → "waiting on first meeting").
  return t.replace(/([a-z,(]\s)(First meeting|Second meeting|Agreement)\b/g, (_m, pre: string, w: string) => pre + w.toLowerCase());
}

// Dec 24 2026 (Niko): each firm type's own sales words on top of the plain steps — what its second meeting is, what
// "won" means — and no NewLight step numbers ("steps 1–3") or NewLight's funnel words (Closing, Activated).
export interface SalesWords { first: string; second: string; won: string; wonShort: string; keepDiscovery?: boolean; /** Dec 31 2026: how "waiting to be signed" reads, when the plain form reads wrong ("waiting to be engaged"). */ waiting?: string }
export const SALES_WORDS: Record<string, SalesWords> = {
  ria: { first: "Intro call", second: "Plan meeting", won: "Agreement signed", wonShort: "Signed", keepDiscovery: true },
  advisor: { first: "Intro call", second: "Recommendation", won: "Account opened", wonShort: "Opened" },
  hybrid: { first: "Intro call", second: "Plan meeting", won: "Agreement signed", wonShort: "Signed", keepDiscovery: true },
  insurance: { first: "Needs analysis", second: "Quote review", won: "Policy issued", wonShort: "Issued" },
  recruiter: { first: "Intro call", second: "Job intake", won: "Engaged", wonShort: "Engaged", waiting: "Waiting on fee agreement" },
};
export function salesWords(text: string, firmType?: string | null): string {
  const w = firmType ? SALES_WORDS[firmType] : undefined;
  if (!w) return text;
  if (!/steps? \d|second meeting|first meeting|paid (&|\+|and) signed|signed agreement|agreements? waiting|closing|activated|discovery/i.test(text)) return text;
  const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
  const low = (x: string) => x[0].toLowerCase() + x.slice(1);
  return text
    .replace(/\s*steps \d+(\s*[–-]\s*\d+)?/g, "")
    .replace(/\bstep \d+\b/g, "")
    .replace(/\bSecond meetings\b/g, `${w.second}s`).replace(/\bsecond meetings\b/g, `${low(w.second)}s`)
    .replace(/\bSecond meeting\b/g, w.second).replace(/\bsecond meeting\b/g, low(w.second))
    .replace(/\bFirst meetings\b/g, `${w.first}s`).replace(/\bfirst meetings\b/g, `${low(w.first)}s`)
    .replace(/\bFirst meeting\b/g, w.first).replace(/\bfirst meeting\b/g, low(w.first))
    .replace(/\bPAID (&|\+|AND) SIGNED\b/g, w.won.toUpperCase())
    .replace(/\b[Pp]aid (&|\+|and) [Ss]igned\b/g, (m) => (m[0] === "P" ? w.won : low(w.won)))
    // Dec 28 2026: "waiting to signed" read wrong; it is "waiting to be signed / issued / opened".
    .replace(/\bwaiting (on|to) signed agreement\b/g, w.waiting ? low(w.waiting) : `waiting to be ${low(w.wonShort)}`)
    .replace(/\bsigned agreement\b/g, low(w.wonShort))
    .replace(/\bAgreements waiting\b/g, w.waiting || `Waiting to be ${low(w.wonShort)}`)
    .replace(/\bAgreement waiting\b/g, w.waiting || `Waiting to be ${low(w.wonShort)}`)
    .replace(/\bCLOSING\b/g, w.second.toUpperCase()).replace(/\bClosing\b/g, cap(w.second)).replace(/\bclosing stage\b/g, `${low(w.second)} stage`)
    .replace(/\bACTIVATED\b/g, "ONBOARDED").replace(/\bActivated\b/g, "Onboarded")
    // RIAs and hybrids have a real Discovery meeting in their own steps; keep the word for them.
    .replace(/\bDISCOVERY\b/g, w.keepDiscovery ? "DISCOVERY" : w.first.toUpperCase()).replace(/\bDiscovery\b/g, w.keepDiscovery ? "Discovery" : w.first)
    .replace(/\bdiscovery meetings\b/g, w.keepDiscovery ? "discovery meetings" : `${low(w.first)}s`).replace(/\bdiscovery meeting\b/g, w.keepDiscovery ? "discovery meeting" : low(w.first))
    // Dec 31 2026: "a first meeting" became "a intro call".
    .replace(/\b([Aa]) (intro|Intro|INTRO)\b/g, "$1n $2");
}

/** Keeps every text node under `root` in firm words while it is on screen. Returns a stop function.
 *  Dec 22 2026: `rep` also turns "Salesman / Salesmen" into the firm's word (Sales rep, Agent, BD rep). */
export function watchFirmWords(root: HTMLElement, rep?: RepWords, firmType?: string | null): () => void {
  const firmWords = (v: string) => { const t = whiteLabel(salesWords(baseWords(v), firmType)); return rep ? withRepWords(t, rep) : t; };
  const fix = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const v = n.nodeValue || "";
      const w = firmWords(v);
      if (w !== v) n.nodeValue = w;
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const el = n as Element;
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || (el as HTMLElement).isContentEditable) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const p = t.parentElement;
      if (p && (p.tagName === "TEXTAREA" || p.isContentEditable)) continue;
      const v = t.nodeValue || "";
      const w = firmWords(v);
      if (w !== v) t.nodeValue = w;
    }
  };
  fix(root);
  const obs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") fix(m.target);
      else m.addedNodes.forEach(fix);
    }
  });
  obs.observe(root, { subtree: true, childList: true, characterData: true });
  return () => obs.disconnect();
}
