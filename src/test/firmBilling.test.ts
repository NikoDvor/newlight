import { describe, it, expect } from "vitest";
import { bandText, countdown, dueDeadline, nextPayment, showBand } from "@/lib/firmBilling";

const row = (due: string, p: Record<string, unknown> = {}) => ({ id: due, label: "Monthly", amount: 2500, due_date: due, status: "scheduled", method: "card", ...p });
const now = new Date("2026-12-16T01:00:00Z"); // Dec 15, 5 PM Pacific

describe("firm payment due", () => {
  it("is due at the end of the due date, Pacific time", () => {
    expect(dueDeadline("2026-12-20").toISOString()).toBe("2026-12-21T07:59:59.000Z");
    expect(dueDeadline("2026-07-01").toISOString()).toBe("2026-07-02T06:59:59.000Z");
  });
  it("picks the earliest unpaid payment", () => {
    const n = nextPayment([row("2027-01-15"), row("2026-12-01", { status: "paid" }), row("2026-12-20")], now)!;
    expect(n.row.due_date).toBe("2026-12-20");
    expect(n.state).toBe("due");
    expect(showBand(n)).toBe(true);
  });
  it("shows the band only within a week, when overdue or when a charge failed", () => {
    expect(showBand(nextPayment([row("2027-01-15")], now))).toBe(false);
    expect(nextPayment([row("2026-12-14")], now)!.state).toBe("overdue");
    expect(nextPayment([row("2027-01-15", { status: "failed" })], now)!.state).toBe("failed");
    expect(nextPayment([row("2026-12-01", { status: "paid" })], now)).toBeNull();
  });
  it("formats the countdown and the band", () => {
    expect(countdown(90061000)).toBe("1d 01h 01m 01s");
    expect(countdown(-3600000)).toBe("overdue 0d 01h 00m 00s");
    expect(bandText(nextPayment([row("2026-12-20", { method: "wire" })], now)!)).toBe("$2,500.00 due Dec 20 by bank wire.");
  });
});
