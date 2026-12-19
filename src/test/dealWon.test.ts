import { describe, it, expect } from "vitest";
import { dealWonAt, isNoCharge } from "@/lib/dealWon";

describe("deal won", () => {
  it("paid + signed wins at paid time", () => {
    expect(dealWonAt({ paid_signed_at: "2026-12-18T10:00:00Z" })).toBe("2026-12-18T10:00:00Z");
    expect(dealWonAt({ pay_sign_status: "paid_signed", updated_at: "2026-12-17T00:00:00Z" })).toBe("2026-12-17T00:00:00Z");
  });
  it("no charge wins on its close date and is $0", () => {
    const d = { pay_sign_status: "no_charge", close_date: "2026-12-18" };
    expect(dealWonAt(d)).toBe("2026-12-18T20:00:00.000Z");
    expect(isNoCharge(d)).toBe(true);
    expect(isNoCharge({ ...d, paid_signed_at: "2026-12-20T00:00:00Z" })).toBe(false); // paid later
  });
  it("not won otherwise", () => {
    expect(dealWonAt({ pay_sign_status: "pending" })).toBeNull();
    expect(dealWonAt(null)).toBeNull();
  });
});
