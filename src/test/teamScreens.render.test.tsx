// Smoke-renders the Team & Access screens with sample data (Dec 26 2026): every tab and dialog opens without crashing.
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const members = [
  { id: "m1", client_id: "c1", full_name: "Olga Owner", email: "o@x.com", position: "Owner / principal", status: "active", user_id: "u1", invited_at: "2026-12-01T00:00:00Z" },
  { id: "m2", client_id: "c1", full_name: "Sam Rep", email: "s@x.com", position: "Sales rep (licensed)", status: "invited", user_id: "u2", invited_at: "2026-12-01T00:00:00Z", extra_modules: ["statistics"], removed_modules: [] },
  { id: "m3", client_id: "c1", full_name: "Pat Para", email: "p@x.com", position: "Paraplanner", status: "paused", user_id: "u3" },
];
const tables: Record<string, any> = {
  firm_team_members: members, activation_drafts: { form_data: { firm4: { team: [{ name: "New Person", email: "n@x.com", role: "Paraplanner" }] } } },
  nl_sales_teams: [{ id: "t1", name: "East", manager_user_id: "u1" }], firm_positions: [{ id: "p1", name: "Closer", modules: ["insights"], own_leads_only: true }],
  firm_login_log: [{ user_id: "u1", signed_in_at: "2026-12-25T10:00:00Z", client_id: "c1" }],
  firm_change_log: [{ changed_at: "2026-12-26T10:00:00Z", table_name: "firm_team_members", action: "insert", changed_by: "u1", row_id: "m2", before: null, after: { full_name: "Sam Rep", position: "Sales rep (licensed)" } }],
  clients: [{ id: "c1", business_name: "Cedar Wealth", is_demo: false, firm_type: "ria" }],
};
function q(t: string) {
  const res = () => ({ data: tables[t] ?? [], error: null, count: 0 });
  const b: any = new Proxy({}, { get: (_o, k) => (k === "then" ? (f: any, r: any) => Promise.resolve(res()).then(f, r) : k === "maybeSingle" || k === "single" ? () => Promise.resolve({ data: Array.isArray(tables[t]) ? tables[t][0] : tables[t], error: null }) : () => b) });
  return b;
}
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (t: string) => q(t), rpc: () => Promise.resolve({ data: null, error: null }), functions: { invoke: () => Promise.resolve({ data: {}, error: null }) }, auth: { getUser: () => Promise.resolve({ data: { user: null } }) } } }));
vi.mock("@/contexts/WorkspaceContext", () => ({ useWorkspace: () => ({ isAdmin: true, user: { id: "u1", email: "o@x.com" }, userRole: "admin" }) }));

import { setAccountScope } from "@/lib/accountScope";
import { FirmSessionContext } from "@/lib/firmTeam";
import FirmPositions from "@/pages/firm/FirmPositions";
import AdminTeamsHub from "@/pages/admin/AdminTeamsHub";
vi.mock("@/pages/admin/AdminTeam", () => ({ default: () => <div>platform users</div> }));

describe("Team & Access screens render", () => {
  it("firm Team & Access: every tab and the dialogs", async () => {
    setAccountScope({ clientId: "c1", name: "Cedar Wealth", firmType: "ria", steps: [1, 2, 3] } as any);
    render(<MemoryRouter><FirmSessionContext.Provider value={{ position: null, myPosition: null, canManageTeam: true, previewing: false }}><FirmPositions /></FirmSessionContext.Provider></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Sam Rep")).toBeTruthy());
    expect(screen.getByText("Paused")).toBeTruthy();
    expect(screen.getByText(/custom pages/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("More for Sam Rep"));
    fireEvent.click(screen.getByText("Extra or fewer pages…"));
    expect(screen.getByText("Pages for Sam Rep")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Close"));
    fireEvent.click(screen.getByLabelText("More for Sam Rep"));
    fireEvent.click(screen.getByText(/Cancel invite and remove/));
    expect(screen.getByText("Remove Sam Rep?")).toBeTruthy();
    fireEvent.click(screen.getByText("Cancel"));
    fireEvent.click(screen.getByRole("tab", { name: "Positions & pages" }));
    await waitFor(() => expect(screen.getByText(/The owner always sees everything/)).toBeTruthy());
    fireEvent.click(screen.getByText("Closer"));
    await waitFor(() => expect(screen.getByText("Save position")).toBeTruthy());
    expect(screen.getByDisplayValue("Closer")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("checkbox").find((c) => !(c as HTMLInputElement).disabled && !(c as HTMLInputElement).checked)!);
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Teams" }));
    expect(screen.getByDisplayValue("East")).toBeTruthy();
    // Dec 30 2026 (Niko): firm accounts have no History tab (it stays on the admin Firm teams hub, tested below).
    expect(screen.queryByRole("tab", { name: "History" })).toBeNull();
    setAccountScope(null);
  });
  it("admin Firm teams hub lists every firm's people with history", async () => {
    render(<MemoryRouter><AdminTeamsHub /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Sam Rep")).toBeTruthy());
    expect(screen.getAllByText("Cedar Wealth").length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByText("History")[0]);
    await waitFor(() => expect(screen.getByText(/Edit in their Team & Access/)).toBeTruthy());
  });
});
