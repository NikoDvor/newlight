import { describe, it, expect } from "vitest";
import { withRepWords, repWords } from "@/lib/firmWorkspace";
import { firmNav, positionAccess, pathAllowed } from "@/lib/firmModules";
import { firmText, firmNavGroups } from "@/lib/firmAdminNav";
import { memberTitle } from "@/lib/firmTeam";
import { ROLES_BY_TYPE } from "@/lib/firmActivation";
import { FIRM_RPC_MAP, isWriteRpc } from "@/lib/accountScope";

const keys = (t: Parameters<typeof firmNav>[0], pos: string | null, sells = false) =>
  firmNav(t, [1, 2, 3], pos, sells).flatMap((g) => g.modules.map((m) => m.key));

describe("firm sales seats (Dec 22 2026)", () => {
  it("calls salespeople by the firm's word", () => {
    expect(withRepWords("Salesmen Performance", repWords("insurance"))).toBe("Agents Performance");
    expect(withRepWords("One file per salesman", repWords("ria"))).toBe("One file per advisor");
    expect(withRepWords("a salesman's leads", repWords("recruiter"))).toBe("a recruiter's leads");
    expect(withRepWords("Salesmen", repWords("agency"))).toBe("Sales reps");
    expect(firmText("Salesman board", "insurance", "Summit")).toBe("Agent board");
    const titles = firmNavGroups("insurance", [1, 2, 3], null).flatMap((g) => g.items.map((i) => i.title));
    expect(titles).toContain("Agents");
    expect(titles.some((t) => /Salesm/.test(t))).toBe(false);
  });
  it("gives owners and lead advisors the sales tools only when they work their own leads", () => {
    expect(keys("ria", "Owner / principal")).not.toContain("my-dialer");
    expect(keys("ria", "Owner / principal", true)).toContain("my-dialer");
    expect(keys("ria", "Owner / principal", true)).toContain("prospects"); // keeps everything else
    expect(keys("ria", "Lead / senior advisor", true)).toContain("my-leads");
    expect(keys("insurance", "Writing agent (producer)")).toContain("my-dialer");
    expect(pathAllowed("/firm/my/dialer", "ria", [3], "Owner / principal", true)).toBe(true);
    expect(pathAllowed("/firm/my/dialer", "ria", [3], "Owner / principal", false)).toBe(false);
  });
  it("maps every position of every firm type to real access", () => {
    expect(positionAccess("Service team").why).not.toMatch(/Not mapped/);
    for (const t of ["ria", "advisor", "hybrid", "insurance", "recruiter", "agency"] as const) {
      for (const p of ROLES_BY_TYPE[t]) expect(positionAccess(p).why, `${t}: ${p}`).not.toMatch(/Not mapped/);
    }
  });
  it("shows a person's own title, else their position", () => {
    expect(memberTitle({ title: " Wealth advisor ", position: "Sales rep (licensed)" })).toBe("Wealth advisor");
    expect(memberTitle({ title: null, position: "Sales rep (licensed)" })).toBe("Sales rep (licensed)");
  });
  it("runs the salesperson tools on firm versions and refuses NewLight-only saves", () => {
    for (const k of ["nl_dialer_lead_details", "nl_dialer_find_by_phone", "check_lead_claimed", "nl_noshows_to_rebook", "set_my_avatar"]) expect(FIRM_RPC_MAP[k]).toMatch(/^firm_/);
    expect(isWriteRpc("nl_log_external_first_meeting")).toBe(true);
    expect(isWriteRpc("nl_text_template_save")).toBe(true);
    expect(isWriteRpc("nl_met_before")).toBe(false);
    expect(isWriteRpc("nl_text_stats")).toBe(false);
    expect(isWriteRpc("nl_meeting_message_log")).toBe(false);
    for (const w of ["nl_log_call", "nl_update_call", "nl_pool_import", "nl_territory_move", "nl_auto_pull_now", "nl_zoom_setup_skip", "nl_contractor_end", "nl_assign_calendar_template"]) expect(isWriteRpc(w), w).toBe(true);
    for (const r of ["nl_met_before", "nl_text_flags", "nl_contractor_my_packet", "growth_site_traffic", "nl_revenue_overview", "list_lead_conflicts"]) expect(isWriteRpc(r), r).toBe(false);
  });
});
