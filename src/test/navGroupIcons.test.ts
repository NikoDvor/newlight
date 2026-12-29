import { describe, expect, it } from "vitest";
import { Building2, Send, Target, UserCircle, Trophy, Briefcase } from "lucide-react";
import { groupIcon } from "@/lib/navGroupIcons";

describe("sidebar dropdown icons", () => {
  it("matches by the dropdown's name", () => {
    expect(groupIcon("Clients")).toBe(Building2);
    expect(groupIcon("Outreach")).toBe(Send);
    expect(groupIcon("Leads & Outreach")).toBe(Target);
    expect(groupIcon("Closing & Results")).toBe(Trophy);
    expect(groupIcon("My Account")).toBe(UserCircle);
  });
  it("falls back to the first page's icon", () => {
    expect(groupIcon("Odds and ends", Send)).toBe(Send);
    expect(groupIcon("Odds and ends")).toBe(Briefcase);
  });
});
