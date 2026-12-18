import { describe, expect, it } from "vitest";
import { buildWeekly, lastWeeks, reportDoc, weekOf, weeksOfMonth } from "@/lib/periodReport";

describe("weekly reports", () => {
  it("weeks are Monday to Sunday; a month's weeks are clipped to the month", () => {
    expect(lastWeeks(2, "2026-12-18").map((w) => w.start)).toEqual(["2026-12-07", "2026-11-30"]);
    const ws = weeksOfMonth("2026-12-01");
    expect(ws[0].start).toBe("2026-12-01");
    expect(ws[ws.length - 1].end).toBe("2027-01-01");
    expect(ws.map((w) => w.start)).toEqual(["2026-12-01", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  });
  it("counts the week against the week before", () => {
    const w = buildWeekly({ clientName: "Cedar", week: weekOf("2026-12-07"), scans: [], citations: [],
      events: [
        { event_type: "pageview", channel: "Google", created_at: "2026-12-08T15:00:00", visitor_id: "a" },
        { event_type: "pageview", channel: "Google", created_at: "2026-12-08T16:00:00", visitor_id: "b" },
        { event_type: "form_submit", channel: "Google", created_at: "2026-12-09T15:00:00" },
        { event_type: "pageview", channel: "Direct", created_at: "2026-12-02T15:00:00", visitor_id: "c" },
      ],
      done: [{ module: "seo", title: "Keyword research", done_at: "2026-12-10T12:00:00" }] });
    expect(w.kpis.find((k) => k.k === "visits")).toMatchObject({ value: 2, prev: 1 });
    expect(w.kpis.find((k) => k.k === "leads")!.value).toBe(1);
    expect(w.work).toHaveLength(1);
    expect(w.highlights[0]).toMatch(/up 100%/);
    expect(reportDoc({ kind: "weekly", clientName: "Cedar", weekly: w })).toContain("Keyword research");
  });
});
