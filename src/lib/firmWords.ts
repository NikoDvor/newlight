import { withRepWords, type RepWords } from "@/lib/firmWorkspace";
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

/** Keeps every text node under `root` in firm words while it is on screen. Returns a stop function.
 *  Dec 22 2026: `rep` also turns "Salesman / Salesmen" into the firm's word (Sales rep, Agent, BD rep). */
export function watchFirmWords(root: HTMLElement, rep?: RepWords): () => void {
  const firmWords = (v: string) => { const t = baseWords(v); return rep ? withRepWords(t, rep) : t; };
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
