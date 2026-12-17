import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { monthKey } from "@/lib/serviceOps";

const NOW_M = monthKey(new Date());
const client = { id: "c1", name: "Harbor Wealth", steps: [1, 2], services: ["market-research", "website", "seo", "ai-visibility", "social-media", "ads", "landing-pages", "funnels"], firm: true, package: "enterprise",
  initialFee: 10000, recurringFee: 2500, signedAt: "2026-11-01T00:00:00Z", guaranteeStart: "2026-11-01T00:00:00Z", activatedAt: "2026-11-05T00:00:00Z", kpi: "20 meetings a month", dealId: "d1" };
const items = [
  { id: "w1", client_id: "c1", module: "ads", stage: 1, title: "Ad copy and creative", status: "todo", due_on: "2026-01-01", needs_approval: false, approval_status: null },
  { id: "w2", client_id: "c1", module: "ads", stage: 1, title: "Compliance review of the ads", status: "waiting_client", due_on: "2027-12-01", needs_approval: true, approval_status: "pending", sent_for_approval_at: "2026-12-01T00:00:00Z" },
];
vi.mock("@/lib/serviceData", () => ({
  loadSvcClients: async () => [client],
  loadServices: async () => [{ id: "s1", client_id: "c1", module: "ads", started_on: "2026-11-05", paused: false, access_needed: null, notes: null }],
  loadWork: async () => items,
  loadMetrics: async () => [{ client_id: "c1", module: "ads", metric: "booked", period: NOW_M, value: 7 }, { client_id: "c1", module: "overall", metric: "pipeline_value", period: NOW_M, value: 4000 }],
  loadPlans: async () => [],
  saveMetric: vi.fn(), savePlan: vi.fn(), setPaused: vi.fn(), startService: vi.fn(async () => 6),
  saveItem: vi.fn(), sendForApproval: vi.fn(), finishItem: vi.fn(), reopenItem: vi.fn(), deleteItem: vi.fn(), clientDecide: vi.fn(),
}));
vi.mock("@/lib/firmGoLive", () => ({ loadActivationQueue: async () => [{ clientId: "q1", name: "Summit Advisors", owner: null, pkg: "growth", paidAt: "2026-12-15T00:00:00Z", dealId: "d9", kind: "won", demo: true }] }));
vi.mock("@/components/service/ServiceDashboard", () => ({ default: () => <div>service day</div> }));
vi.mock("@/contexts/WorkspaceContext", () => ({ useWorkspace: () => ({ user: { id: "u1" } }) }));
vi.mock("@/integrations/supabase/client", () => {
  const q: any = new Proxy({}, { get: (_t, p) => (p === "then" ? (r: any) => r({ data: [], error: null }) : () => q) });
  return { supabase: { from: () => q, rpc: async () => ({ data: [], error: null }) } };
});

import GrowthAdvisor from "@/components/service/GrowthAdvisor";
import ServiceWorkspace from "@/components/outreach/ServiceWorkspace";
import { OUTREACH_MODULES } from "@/lib/outreachModules";

describe("AI Growth Advisor", () => {
  it("Today: tasks, activations, check-ins and late and waiting work", async () => {
    render(<MemoryRouter><GrowthAdvisor view="today" /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText("Ad copy and creative").length).toBeGreaterThan(0));
    expect(screen.getAllByText("Compliance review of the ads").length).toBeGreaterThan(0);
    expect(screen.getByText("Activation Meeting (4)")).toBeTruthy();
    expect(screen.getByText("Client check-ins")).toBeTruthy();
  });
  it("Clients: the monitor opens a client's reasons and goal", async () => {
    render(<MemoryRouter><GrowthAdvisor view="clients" /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Harbor Wealth")).toBeTruthy());
    expect(screen.getByText(/7 services not started/)).toBeTruthy();
    fireEvent.click(screen.getByText("Harbor Wealth"));
    expect(screen.getByText("Why it's flagged")).toBeTruthy();
    expect(screen.getByText("Save goal")).toBeTruthy();
  });
  it("Activations and Services", async () => {
    const { unmount } = render(<MemoryRouter><GrowthAdvisor view="activations" /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole("button", { name: "Run Activation Meeting (4)" })).toBeTruthy());
    expect(screen.getByText("Summit Advisors")).toBeTruthy();
    unmount();
    render(<MemoryRouter><GrowthAdvisor view="services" /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Step One · Get Found")).toBeTruthy());
    expect(screen.getByText("Step Two · Fill the Calendar")).toBeTruthy();
  });
  it("Services → one module's overview", async () => {
    render(<MemoryRouter><GrowthAdvisor view="services" slug="ads" /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText(/Client progress/)).toBeTruthy());
    expect(screen.getByText("Team workload")).toBeTruthy();
    expect(screen.getByText(/Open Ads workspace/)).toBeTruthy();
  });
});

describe("Outreach service workspace", () => {
  it("draws the board by stage with late and waiting work, and the other tabs", async () => {
    const ads = OUTREACH_MODULES.find((m) => m.slug === "ads")!;
    render(<MemoryRouter><ServiceWorkspace m={ads} /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Ad copy and creative")).toBeTruthy());
    expect(screen.getByText("Creative")).toBeTruthy();
    expect(screen.getByText(/with client/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "clients" }));
    expect(screen.getByText("Their board")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "results" }));
    expect(screen.getByText("Meetings booked")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "playbook" }));
    expect(screen.getByText(/Launch campaigns with tracking/)).toBeTruthy();
  });
});
