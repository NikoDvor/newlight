import { supabase } from "@/integrations/supabase/client";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";

/**
 * The four NewLight services + Results, and which ones each client pays for (Dec 8 2026, Jordan:
 * "every client should only have the tabs included in the services they pay for").
 *
 * OPEN QUESTION: packages today are Growth (Steps 1+2 = all four services), Command Center (Step 3, none)
 * and Enterprise (all four). Services are not sold one by one, and old workspaces still hold legacy values
 * ("starter"). Until that is decided, unknown / legacy packages show all four. Change servicesFor() only.
 */
export type ServiceKey = "website" | "seo_ai" | "ads" | "linkedin";
export const SERVICES: { key: ServiceKey; label: string; modules: string[] }[] = [
  { key: "website", label: "Website", modules: ["website"] },
  { key: "seo_ai", label: "SEO / AI Visibility", modules: ["seo", "ai_visibility"] },
  { key: "ads", label: "Ads", modules: ["ads"] },
  { key: "linkedin", label: "LinkedIn", modules: ["social"] },
];
export const ALL_SERVICES = SERVICES.map((s) => s.key);

export function servicesFor(pkg: string | null | undefined): ServiceKey[] {
  if (pkg === "command_center") return [];
  return ALL_SERVICES; // growth, enterprise, and (for now) legacy / unset
}

export function serviceForModule(module: string): ServiceKey | null {
  return SERVICES.find((s) => s.modules.includes(module))?.key ?? null;
}

/** NewLight training demo workspace — not a real client. */
export const DEMO_CLIENT_ID = "6e1a0c00-0000-4000-8000-00000000a001";

export interface ServiceClient { id: string; business_name: string; service_package: string | null; services: ServiceKey[] }

/** Client workspaces NewLight serves (not NewLight Internal, not the training demo). */
export async function loadServiceClients(): Promise<ServiceClient[]> {
  const { data } = await (supabase as any).from("clients").select("id, business_name, service_package, status")
    .neq("id", NEWLIGHT_INTERNAL_CLIENT_ID).neq("id", DEMO_CLIENT_ID).order("business_name");
  return ((data || []) as any[])
    .filter((c) => c.status !== "archived" && c.status !== "cancelled")
    .map((c) => ({ id: c.id, business_name: c.business_name || "Unnamed client", service_package: c.service_package, services: servicesFor(c.service_package) }));
}

/** Link into admin Growth Systems for a client and tab. */
export function growthLink(clientId: string, tab: ServiceKey | "results", sub?: string) {
  const p = new URLSearchParams({ client: clientId, tab });
  if (sub) p.set("sub", sub);
  return `/admin/growth?${p.toString()}`;
}
