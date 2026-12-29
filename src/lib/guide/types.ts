// App tour + question search (Dec 28 2026, Niko): one guide entry per page powers both. The tour walks the person's
// own sidebar chapter by chapter (dropdown = chapter, page = lesson, section = step); the header search answers
// "where is…" questions from the same entries. Content: src/lib/guide/catalog*.ts. Rules: buildTour.ts, search.ts.
export type Portal = "admin" | "employee" | "firm";

/** One highlighted spot on a page. `find`: "h1", a CSS selector ("#id", "[data-tour=x]"), or the text a heading,
 *  tab or button starts with (the nearest card around it lights up). `tab`: text of a tab to open first. */
export interface GuideStep { find?: string; tab?: string; title: string; body: string }
export interface GuideQA { q: string; a: string; k?: string[]; step?: number }
export interface GuideEntry {
  paths: string[];          // exact paths (no query); "/admin/outreach/*" matches any one segment
  title?: string;           // defaults to the sidebar name
  summary: string;          // what the page is for, in plain words
  steps?: GuideStep[];
  qa?: GuideQA[];
  keywords?: string[];
}

/** A page as the person's sidebar shows it right now. */
export interface NavPage { title: string; url: string; description?: string; chapter: string; locked?: boolean }

export interface TourStep {
  key: string;              // stable id for resuming: <url>#<n>
  route: string;
  find?: string;
  tab?: string;
  title: string;
  body: string;
  chapter: string;
  page: string;             // page title
  pageNo: number;           // 1-based page number in the tour
  pages: number;
  kind: "welcome" | "page" | "section" | "finish";
}
