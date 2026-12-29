import type { GuideEntry, NavPage, Portal, TourStep } from "./types";
import { cleanPath, entryFor } from "./match";

const WELCOME: Record<Portal, string> = {
  admin: "This tour walks the whole Command Center, chapter by chapter, the same order as your sidebar. Each page gets a short explanation, then the parts that matter on it.",
  employee: "This tour walks every page of your sales portal, in the same order as your sidebar: what each page is for and the parts you'll use every day.",
  firm: "This tour walks every page your team can open, in the same order as your sidebar: what each page is for and the parts you'll use every day.",
};

/** The full tour for what this person sees: welcome → each chapter's pages (intro + sections) → finish.
 *  Locked pages (a demo shown as a smaller package) get one step saying what they'd unlock. */
export function buildTour(portal: Portal, nav: NavPage[], catalog: GuideEntry[], appName: string, text: (s: string) => string = (s) => s): TourStep[] {
  const pages = dedupe(nav);
  const out: Omit<TourStep, "pages">[] = [];
  const home = pages[0]?.url || "/";
  out.push({ key: "welcome", route: cleanPath(home), title: `Welcome to ${appName}`, body: WELCOME[portal] + " Use Chapters to jump around. Close it any time: it picks up where you left off, and Settings has a button to start it again.", chapter: "Welcome", page: "Welcome", pageNo: 0, kind: "welcome" });
  pages.forEach((pg, idx) => {
    const route = cleanPath(pg.url);
    const e = entryFor(route, catalog);
    const title = text(e?.title || pg.title);
    if (pg.locked) {
      out.push({ key: `${route}#0`, route, find: "h1", title: `${title} (locked)`, body: text((e?.summary || pg.description || "") + " It's locked in this package; a bigger package unlocks it."), chapter: pg.chapter, page: title, pageNo: idx + 1, kind: "page" });
      return;
    }
    out.push({ key: `${route}#0`, route, find: "h1", title, body: text(e?.summary || pg.description || `What's on ${title}.`), chapter: pg.chapter, page: title, pageNo: idx + 1, kind: "page" });
    (e?.steps || []).forEach((s, n) => out.push({ key: `${route}#${n + 1}`, route, find: s.find, tab: s.tab, title: text(s.title), body: text(s.body), chapter: pg.chapter, page: title, pageNo: idx + 1, kind: "section" }));
  });
  out.push({ key: "finish", route: cleanPath(home), title: "That's the whole app", body: "You've seen every page. Lost later? Type what you're looking for in the search at the top (\"invite\", \"logo\", \"calling hours\") and it takes you there. Settings → Take the app tour starts this again.", chapter: "Done", page: "Done", pageNo: pages.length + 1, kind: "finish" });
  return out.map((s) => ({ ...s, pages: pages.length }));
}

/** Just one page: its intro and sections (search → "Show me"). */
export function pageTour(path: string, nav: NavPage[], catalog: GuideEntry[], text: (s: string) => string = (s) => s): TourStep[] {
  const route = cleanPath(path);
  const pg = dedupe(nav).find((p) => cleanPath(p.url) === route);
  const e = entryFor(route, catalog);
  const title = text(e?.title || pg?.title || "This page");
  const steps: TourStep[] = [{ key: `${route}#0`, route, find: "h1", title, body: text(e?.summary || pg?.description || ""), chapter: pg?.chapter || "", page: title, pageNo: 1, pages: 1, kind: "page" }];
  (e?.steps || []).forEach((s, n) => steps.push({ key: `${route}#${n + 1}`, route, find: s.find, tab: s.tab, title: text(s.title), body: text(s.body), chapter: pg?.chapter || "", page: title, pageNo: 1, pages: 1, kind: "section" }));
  return steps;
}

/** Chapters for the jump menu: name → first step index of each page. */
export function chapters(tour: TourStep[]): { chapter: string; pages: { page: string; at: number }[] }[] {
  const out: { chapter: string; pages: { page: string; at: number }[] }[] = [];
  tour.forEach((s, i) => {
    if (s.kind !== "page") return;
    let c = out.find((x) => x.chapter === s.chapter);
    if (!c) { c = { chapter: s.chapter, pages: [] }; out.push(c); }
    c.pages.push({ page: s.page, at: i });
  });
  return out;
}

function dedupe(nav: NavPage[]): NavPage[] {
  const seen = new Set<string>();
  return nav.filter((p) => { const k = cleanPath(p.url); if (seen.has(k)) return false; seen.add(k); return true; });
}
