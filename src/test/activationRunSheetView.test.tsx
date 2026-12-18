import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const facts = { owner_invited: true, owner_signed_in: true, team_total: 2, team_invited: 1, team_signed_in: 1, households: 0, documents: 0, calendars: 0,
  owner_calendar: false, setup_open: 1, setup_done: 0, branded: false, approved_wording: 0, registry_ok: false, a2p_status: null, leads: 0 };
vi.mock("@/integrations/supabase/client", () => {
  const q: any = { select: () => q, eq: () => q, order: () => q, limit: () => q, maybeSingle: async () => ({ data: null }), insert: () => q, update: () => q, single: async () => ({ data: { id: "d1" } }) };
  return { supabase: { rpc: async () => ({ data: facts }), from: () => q, auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } } };
});
import ActivationRunSheet from "@/components/firm/ActivationRunSheet";

describe("ActivationRunSheet", () => {
  it("draws the meeting with live checks from the account", async () => {
    render(<MemoryRouter><ActivationRunSheet clientId="c1" firmName="Harbor Wealth" ownerName="Sam Ortiz" steps={[1, 2, 3]} insurance={false} waiting={["Compliance contact"]} /></MemoryRouter>);
    expect(screen.getByText("Go live with Harbor Wealth")).toBeTruthy();
    expect(screen.getByText(/Sam signs in for the first time/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Signed in")).toBeTruthy());
    expect(screen.getByText("1 of 2 invited · 1 signed in")).toBeTruthy();
    expect(screen.getByText(/Compliance contact: who sends it/)).toBeTruthy();
    expect(screen.getByText("1 of 15")).toBeTruthy();
  });
});
