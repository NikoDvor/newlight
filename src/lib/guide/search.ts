import type { GuideEntry, NavPage } from "./types";
import { cleanPath, entryFor } from "./match";

export interface SearchHit { kind: "answer" | "page" | "section"; title: string; detail: string; url: string; step?: number; score: number; chapter?: string }

// Words people use for the same thing.
const SYN: Record<string, string[]> = {
  invite: ["add", "teammate", "employee", "user", "member", "hire", "login", "access", "person", "staff"],
  logo: ["brand", "branding", "colors", "colour", "color", "icon", "look"],
  password: ["reset", "forgot", "login", "sign", "signin", "two-step", "2fa", "code"],
  call: ["dial", "dialer", "phone", "calling", "ring"],
  lead: ["leads", "prospect", "prospects", "contact", "contacts", "list"],
  meeting: ["meetings", "appointment", "booking", "book", "calendar", "schedule", "zoom"],
  pay: ["payment", "billing", "invoice", "charge", "bill", "plan", "price", "subscription"],
  approve: ["approval", "compliance", "review", "submit", "post", "ad"],
  export: ["download", "exam", "audit", "csv", "zip", "records"],
  dnc: ["do-not-call", "do", "not", "opt-out", "optout", "stop", "unsubscribe"],
  stats: ["statistics", "numbers", "report", "reports", "metrics", "close", "rate", "results"],
  install: ["app", "download", "phone", "home", "screen", "iphone", "android"],
  recording: ["recordings", "video", "transcript", "audio"],
};
const STOP = new Set(["the", "a", "an", "to", "do", "i", "my", "how", "where", "is", "can", "in", "of", "for", "and", "on", "what", "find", "see", "get", "it", "me", "we", "our", "change"]);

export const tokens = (s: string) => s.toLowerCase().replace(/[^a-z0-9&' -]/g, " ").split(/[\s-]+/).filter((t) => t && !STOP.has(t));

function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 4 && (b.startsWith(a) || a.startsWith(b))) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  // one edit apart (typos)
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
function expand(q: string[]): string[][] {
  return q.map((t) => {
    const set = new Set([t]);
    for (const [k, v] of Object.entries(SYN)) if (near(t, k) || v.some((x) => near(t, x))) { set.add(k); v.forEach((x) => set.add(x)); }
    return [...set];
  });
}
function score(qx: string[][], text: string, w: number): number {
  const tt = tokens(text);
  if (!tt.length) return 0;
  let s = 0;
  for (const alts of qx) if (alts.some((a) => tt.some((t) => near(a, t)))) s += w;
  return s;
}

/** Ranked results for a query, limited to the pages this person can open (their sidebar). */
export function searchGuide(query: string, nav: NavPage[], catalog: GuideEntry[], text: (s: string) => string = (s) => s, limit = 12): SearchHit[] {
  const q = tokens(query);
  if (!q.length) return [];
  const qx = expand(q);
  const need = Math.max(1, Math.ceil(q.length * 0.6));
  const hits: SearchHit[] = [];
  const seen = new Set<string>();
  for (const pg of nav) {
    const url = cleanPath(pg.url);
    if (seen.has(url)) continue;
    seen.add(url);
    const e = entryFor(url, catalog);
    const title = text(e?.title || pg.title);
    const summary = text(e?.summary || pg.description || "");
    const kw = (e?.keywords || []).join(" ");
    // The page itself
    const matched = qx.filter((alts) => tokens(`${title} ${kw} ${summary} ${pg.chapter}`).some((t) => alts.some((a) => near(a, t)))).length;
    if (matched >= need) hits.push({ kind: "page", title, detail: summary, url, score: score(qx, title, 6) + score(qx, kw, 3) + score(qx, summary, 1) + score(qx, pg.chapter, 1), chapter: pg.chapter });
    // Questions people ask about it
    (e?.qa || []).forEach((x) => {
      const qq = text(x.q), aa = text(x.a);
      const m = qx.filter((alts) => tokens(`${qq} ${(x.k || []).join(" ")}`).some((t) => alts.some((a) => near(a, t)))).length;
      if (m >= need) hits.push({ kind: "answer", title: qq, detail: aa, url, step: x.step, score: score(qx, qq, 5) + score(qx, (x.k || []).join(" "), 4) + score(qx, aa, 1) + 2, chapter: title });
    });
    // Sections on the page
    (e?.steps || []).forEach((s, n) => {
      const st = text(s.title), sb = text(s.body);
      const m = qx.filter((alts) => tokens(`${st} ${sb}`).some((t) => alts.some((a) => near(a, t)))).length;
      if (m >= need) hits.push({ kind: "section", title: `${title} → ${st}`, detail: sb, url, step: n + 1, score: score(qx, st, 4) + score(qx, sb, 1), chapter: title });
    });
  }
  const order = { answer: 0, page: 1, section: 2 } as const;
  return hits.sort((a, b) => b.score - a.score || order[a.kind] - order[b.kind]).slice(0, limit);
}
