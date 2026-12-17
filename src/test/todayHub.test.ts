import { describe, expect, it } from "vitest";
import { dayBucket, isMine } from "@/components/service/TodayHub";
import { lastMonths } from "@/components/service/ModuleOverview";
import type { WorkItem } from "@/lib/serviceOps";

const w = (p: Partial<WorkItem>): WorkItem => ({ id: "1", client_id: "c", module: "seo", stage: 0, title: "t", status: "todo", due_on: null, needs_approval: false, approval_status: null, ...p });

describe("today hub", () => {
  const today = "2026-12-17";
  it("buckets tasks by due date", () => {
    expect(dayBucket(w({ due_on: "2026-12-16" }), today)).toBe("late");
    expect(dayBucket(w({ due_on: today }), today)).toBe("today");
    expect(dayBucket(w({ due_on: "2026-12-24" }), today)).toBe("week");
    expect(dayBucket(w({ due_on: "2026-12-30" }), today)).toBe("later");
    expect(dayBucket(w({ due_on: "2026-12-16", status: "done" }), today)).toBe("none");
    expect(dayBucket(w({ due_on: "2026-12-16", status: "waiting_client" }), today)).not.toBe("late");
  });
  it("mine = assigned to me, or created by me when unassigned", () => {
    expect(isMine(w({ assigned_to: "a" }), "a")).toBe(true);
    expect(isMine(w({ assigned_to: "b", created_by: "a" }), "a")).toBe(false);
    expect(isMine(w({ created_by: "a" }), "a")).toBe(true);
  });
  it("lastMonths gives six months oldest first", () => {
    expect(lastMonths("2026-02-01", 3)).toEqual(["2025-12-01", "2026-01-01", "2026-02-01"]);
  });
});
