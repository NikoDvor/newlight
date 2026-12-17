import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { lead } = vi.hoisted(() => ({ lead: { id: "L1", user_id: "u1", business_name: "Harbor Wealth", owner_name: "Sam Test", email: "sam@x.com", phone: "(805) 555-0142", website: null, city: null, state: null,
  pipeline_stage: "warm", crm_deal_id: null, skipped_discovery: false, provisioned_client_id: null } }));
vi.mock("@/integrations/supabase/client", () => {
  const rows: Record<string, any> = {
    nl_bdr_leads: { maybe: lead, list: [lead] },
    bdr_calendar_events: { list: [{ starts_at: "2026-12-21T17:00:00Z", attendance: null }] },
    nl_lead_form_marks: { list: [] }, bdr_calendars: { maybe: null, list: [] }, employee_profiles: { list: [] },
  };
  const q = (t: string): any => {
    const self: any = new Proxy({}, { get: (_x, p) => {
      if (p === "maybeSingle" || p === "single") return async () => ({ data: rows[t]?.maybe ?? null, error: null });
      if (p === "then") return (r: any) => r({ data: rows[t]?.list ?? [], error: null });
      return () => self;
    } });
    return self;
  };
  return { supabase: { from: (t: string) => q(t), rpc: async () => ({ data: null, error: null }), functions: { invoke: async () => ({ data: {}, error: null }) }, auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } } };
});
vi.mock("@/contexts/WorkspaceContext", () => ({ useWorkspace: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/admin/NewLightHero", () => ({ NewLightHero: ({ title }: any) => <h1>{title}</h1> }));
vi.mock("@/components/packages/PlanPreview", () => ({ usePackageDefaults: () => ({ defs: {}, loaded: false }) }));

import FormsWizard from "@/pages/FormsWizard";

const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/employee/forms-wizard/:leadId" element={<FormsWizard />} />
    <Route path="/admin/forms-wizard/:leadId" element={<FormsWizard />} />
  </Routes></MemoryRouter>);

describe("Forms wizard", () => {
  it("salesmen see forms 1–3: Discovery done from its meeting, Onboarding Prep open, Pay & Sign locked", async () => {
    at("/employee/forms-wizard/L1");
    await waitFor(() => expect(screen.getByText("Harbor Wealth")).toBeTruthy());
    expect(screen.getAllByText("Discovery Meeting (1)").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pay & Sign (3)").length).toBeGreaterThan(0);
    expect(screen.queryByText("Activation Meeting (4)")).toBeNull();
    expect(screen.getAllByText(/Meeting booked/).length).toBeGreaterThan(0);
  });
  it("admins also see Activation Meeting (4)", async () => {
    at("/admin/forms-wizard/L1");
    await waitFor(() => expect(screen.getByText("Harbor Wealth")).toBeTruthy());
    expect(screen.getAllByText("Activation Meeting (4)").length).toBeGreaterThan(0);
  });
  it("ticking Onboarding Prep starts the wizard on the shared prospect section, and skipping asks why", async () => {
    at("/employee/forms-wizard/L1");
    await waitFor(() => expect(screen.getByText("Harbor Wealth")).toBeTruthy());
    fireEvent.click(screen.getAllByText("Skip this stage")[0]);
    expect(screen.getByPlaceholderText(/Why\?/)).toBeTruthy();
    fireEvent.click(screen.getByText("Cancel"));
    fireEvent.click(screen.getAllByText("Onboarding Prep (2)").find((el) => el.closest("button"))!.closest("button")!);
    fireEvent.click(screen.getByText(/Start Onboarding Prep/));
    expect(screen.getByText(/shared by every form/)).toBeTruthy();
    expect((screen.getByDisplayValue("sam@x.com") as HTMLInputElement).value).toBe("sam@x.com");
  });
});
