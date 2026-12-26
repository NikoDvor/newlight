// Smoke-renders the firm Sales reps page from the firm's own team (Dec 26 2026).
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const tables: Record<string, any> = {
  firm_team_members: [{ id: "m2", client_id: "c1", full_name: "Sam Rep", email: "s@x.com", position: "Sales rep (licensed)", status: "invited", user_id: "u2", meeting_room_url: "https://zoom.us/j/1", states: "CA" },
    { id: "m1", client_id: "c1", full_name: "Olga Owner", email: "o@x.com", position: "Owner / principal", status: "active", user_id: "u1" }],
  firm_bdr_calendars: [{ user_id: "u2", booking_slug: "sam-1", is_template: false }],
};
function q(t: string) {
  const b: any = new Proxy({}, { get: (_o, k) => (k === "then" ? (f: any, r: any) => Promise.resolve({ data: tables[t] ?? [], error: null }).then(f, r) : () => b) });
  return b;
}
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (t: string) => q(t) } }));
import { setAccountScope } from "@/lib/accountScope";
import FirmReps from "@/pages/firm/FirmReps";

describe("firm Sales reps", () => {
  it("lists only people who sell, with booking link and room", async () => {
    setAccountScope({ clientId: "c1", name: "Cedar", firmType: "ria", steps: [1, 2, 3] } as any);
    render(<MemoryRouter><FirmReps /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Sam Rep")).toBeTruthy());
    expect(screen.queryByText("Olga Owner")).toBeNull();
    expect(screen.getByText(/\/meet\/sam-1/)).toBeTruthy();
    expect(screen.getByText("https://zoom.us/j/1")).toBeTruthy();
    setAccountScope(null);
  });
});
