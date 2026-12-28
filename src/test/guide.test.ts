import { describe, expect, it } from "vitest";
import { buildTour, chapters, pageTour } from "@/lib/guide/buildTour";
import { searchGuide } from "@/lib/guide/search";
import { entryFor } from "@/lib/guide/match";
import { navPagesFrom } from "@/lib/guide/store";
import { shouldAutoStart } from "@/lib/guide/progress";
import type { GuideEntry } from "@/lib/guide/types";

const CAT: GuideEntry[] = [
  { paths: ["/firm/positions"], summary: "Who's on your team and what each person can open.", steps: [{ find: "Add person", title: "Add someone", body: "Invite a salesman or compliance by email." }],
    qa: [{ q: "How do I invite a teammate?", a: "Team & Access → Add person.", k: ["invite", "add user"], step: 1 }], keywords: ["team", "invite"] },
  { paths: ["/firm/outreach/*"], summary: "One marketing service: its work, results and approvals." },
  { paths: ["/firm/branding"], summary: "Your logo, colors and app name.", qa: [{ q: "Where do I change our logo?", a: "Branding → Logos.", k: ["logo"] }] },
];
const NAV = navPagesFrom([
  { label: "Dashboard", ungrouped: true, items: [{ title: "AI Insights", url: "/firm" }] },
  { label: "Team", items: [{ title: "Team & Access", url: "/firm/positions" }] },
  { label: "System", items: [{ title: "Branding", url: "/firm/branding" }, { title: "SEO", url: "/firm/outreach/seo?x=1", locked: true }] },
]);

describe("guide: tour", () => {
  it("walks the sidebar in order: welcome, page intro + sections, finish", () => {
    const t = buildTour("firm", NAV, CAT, "Cedar Point");
    expect(t[0].kind).toBe("welcome");
    expect(t[0].title).toBe("Welcome to Cedar Point");
    expect(t.map((s) => s.key)).toEqual(["welcome", "/firm#0", "/firm/positions#0", "/firm/positions#1", "/firm/branding#0", "/firm/outreach/seo#0", "finish"]);
    expect(t[2].chapter).toBe("Team");
    expect(t[1].chapter).toBe("Start here");
    expect(t[5].title).toMatch(/locked/);
    expect(t[1].body).toMatch(/What's on AI Insights/); // no entry → still covered
  });
  it("applies the firm's words", () => {
    const t = buildTour("firm", NAV, CAT, "X", (s) => s.replace(/salesman/g, "advisor"));
    expect(t[3].body).toContain("advisor");
  });
  it("chapters for the jump menu, and a one-page tour for Show me", () => {
    const t = buildTour("firm", NAV, CAT, "X");
    expect(chapters(t).map((c) => c.chapter)).toEqual(["Start here", "Team", "System"]);
    const p = pageTour("/firm/positions", NAV, CAT);
    expect(p).toHaveLength(2);
    expect(p[1].find).toBe("Add person");
  });
  it("matches one-segment patterns only", () => {
    expect(entryFor("/firm/outreach/seo", CAT)?.summary).toMatch(/marketing/);
    expect(entryFor("/firm/outreach/seo/x", CAT)).toBeNull();
  });
});

describe("guide: search", () => {
  it("answers questions, with synonyms and typos", () => {
    expect(searchGuide("invite", NAV, CAT)[0]).toMatchObject({ kind: "answer", url: "/firm/positions", step: 1 });
    expect(searchGuide("add teammate", NAV, CAT)[0].url).toBe("/firm/positions");
    expect(searchGuide("logoo", NAV, CAT)[0].url).toBe("/firm/branding");
    expect(searchGuide("brand colors", NAV, CAT).some((h) => h.url === "/firm/branding")).toBe(true);
  });
  it("only shows pages the person can open", () => {
    const nav = NAV.filter((p) => p.url !== "/firm/positions");
    expect(searchGuide("invite", nav, CAT).some((h) => h.url === "/firm/positions")).toBe(false);
    expect(searchGuide("", NAV, CAT)).toEqual([]);
  });
});

describe("guide: auto-start", () => {
  it("opens once for a firm's own people only", () => {
    expect(shouldAutoStart({}, { isStaff: false, impersonating: false })).toBe(true);
    expect(shouldAutoStart({ seen_at: "x" }, { isStaff: false, impersonating: false })).toBe(false);
    expect(shouldAutoStart({}, { isStaff: true, impersonating: false })).toBe(false);
    expect(shouldAutoStart({}, { isStaff: false, impersonating: true })).toBe(false);
  });
});
