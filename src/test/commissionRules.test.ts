import { describe, expect, it } from "vitest";
import { digestSubject, needsAmount, owedLine } from "../../supabase/functions/_shared/commissionRules";

describe("salesman commission reminders", () => {
  it("says who to pay, how much and for which client", () => {
    expect(owedLine({ amount: 1500, salesman_name: "Niko D", client_name: "Acme Wealth" })).toBe("Pay Niko D $1,500.00 commission for Acme Wealth");
  });
  it("asks for the amount while the admin has not typed one", () => {
    const row = { amount: null, salesman_name: "Niko D", client_name: "Acme Wealth" };
    expect(needsAmount(row)).toBe(true);
    expect(owedLine(row)).toBe("Enter commission amount for Acme Wealth (salesman: Niko D)");
  });
  it("daily list counts unpaid rows, the total entered, and the ones missing an amount", () => {
    expect(digestSubject([
      { amount: 1000, salesman_name: "A", client_name: "X" }, { amount: "250.50", salesman_name: "A", client_name: "Y" }, { amount: null, salesman_name: "B", client_name: "Z" },
    ])).toBe("Commission owed: 3 unpaid ($1,250.50), 1 need an amount");
  });
});
