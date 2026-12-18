import { getAccountScope } from "@/lib/accountScope";
import { supabase } from "@/integrations/supabase/client";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";

/**
 * NewLight's services by step (Dec 8 2026, Jordan + Niko). Each client account stores the steps it pays for
 * (clients.active_steps, set on Activation Meeting (4) at activation); admin Growth Systems shows only those steps' tabs.
 *   Step 1 · Get Found (organic): Website · SEO / AI Visibility · LinkedIn
 *   Step 2 · Fill the Calendar (paid → booked meetings): Ads & Funnels (ads, landing pages, LinkedIn funnels)
 *   Step 3 · Win the Client: the client's Command Center app (no Growth Systems tab)
 * Packages are bundles of steps: Growth = 1+2, Command Center = 3, Enterprise = 1+2+3.
 * Clients activated before Dec 8 have no steps saved → worked out from their package (legacy / unset = 1+2).
 */
export type ServiceKey = "website" | "seo_ai" | "ads" | "linkedin";
export type Step = 1 | 2 | 3;
export const STEP_LABEL: Record<Step, string> = { 1: "Get Found", 2: "Fill the Calendar", 3: "Win the Client" };
export const SERVICES: { key: ServiceKey; label: string; step: Step; modules: string[] }[] = [
  { key: "website", label: "Website", step: 1, modules: ["website"] },
  { key: "seo_ai", label: "SEO / AI Visibility", step: 1, modules: ["seo", "ai_visibility"] },
  { key: "linkedin", label: "LinkedIn", step: 1, modules: ["social"] },
  { key: "ads", label: "Ads & Funnels", step: 2, modules: ["ads"] },
];
export const ALL_SERVICES = SERVICES.map((s) => s.key);

export const PACKAGE_STEPS: Record<string, Step[]> = { growth: [1, 2], command_center: [3], enterprise: [1, 2, 3] };

/** Package name for a set of steps (for billing records); "custom" when it isn't one of the three. */
export function packageForSteps(steps: number[]): string {
  const k = [...steps].sort().join(",");
  return k === "1,2" ? "growth" : k === "3" ? "command_center" : k === "1,2,3" ? "enterprise" : "custom";
}

export function stepsFor(activeSteps: number[] | null | undefined, pkg: string | null | undefined): Step[] {
  if (activeSteps && activeSteps.length) return activeSteps.filter((n) => n === 1 || n === 2 || n === 3) as Step[];
  if (pkg && PACKAGE_STEPS[pkg]) return PACKAGE_STEPS[pkg];
  return [1, 2]; // legacy / unset
}

export function servicesFor(steps: Step[]): ServiceKey[] {
  return SERVICES.filter((s) => steps.includes(s.step)).map((s) => s.key);
}

export function serviceForModule(module: string): ServiceKey | null {
  return SERVICES.find((s) => s.modules.includes(module))?.key ?? null;
}

/** NewLight training demo workspace — not a real client. */
export const DEMO_CLIENT_ID = "6e1a0c00-0000-4000-8000-00000000a001";

export interface ServiceClient { id: string; business_name: string; service_package: string | null; steps: Step[]; stepsSaved: boolean; services: ServiceKey[]; paused?: boolean }

/** Client workspaces NewLight serves (not NewLight Internal, not the training demo). */
export async function loadServiceClients(): Promise<ServiceClient[]> {
  // Inside a firm account the list is just that firm (NewLight Account included).
  const q = (supabase as any).from("clients").select("id, business_name, service_package, status, active_steps, former_client_at, billing_paused_at");
  const { data } = await (getAccountScope() ? q : q.neq("id", NEWLIGHT_INTERNAL_CLIENT_ID).neq("id", DEMO_CLIENT_ID)).order("business_name");
  return ((data || []) as any[])
    // Dec 18 2026: former clients are never worked; paused clients stay listed but flagged.
    .filter((c) => c.status !== "archived" && c.status !== "cancelled" && !c.former_client_at)
    .map((c) => {
      const steps = stepsFor(c.active_steps, c.service_package);
      return { id: c.id, business_name: c.business_name || "Unnamed client", service_package: c.service_package, steps,
        stepsSaved: (c.active_steps || []).length > 0, services: servicesFor(steps), paused: !!c.billing_paused_at };
    });
}

/** Where a service's work is done (Dec 17 2026: Outreach; Growth Systems was removed from admin). "results" → the AI Growth Advisor. */
export function growthLink(_clientId: string, tab: ServiceKey | "results", sub?: string) {
  if (tab === "results") return "/admin/growth-advisor";
  const slug = tab === "seo_ai" ? (sub === "ai" ? "ai-visibility" : "seo") : tab === "linkedin" ? "social-media" : tab;
  return `/admin/outreach/${slug}`;
}
