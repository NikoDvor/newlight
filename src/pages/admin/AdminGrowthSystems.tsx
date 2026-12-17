import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Building2 } from "lucide-react";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { SERVICES, STEP_LABEL, loadServiceClients, type ServiceClient, type ServiceKey } from "@/lib/clientServices";

/**
 * Growth Systems (Dec 8 2026). Since Dec 17 2026 only inside firm accounts (/firm/growth); removed from NewLight admin, where the AI Growth Advisor took its place. Pick a company at the top, then
 * Step 1 · Get Found (Website · SEO / AI Visibility · LinkedIn), Step 2 · Fill the Calendar (Ads & Funnels), Results.
 * Only the steps the client pays for show (clients.active_steps, set on Activation Meeting (4)).
 * The tabs reuse the existing module pages; they read the active client, which the picker sets.
 * Deep links: /admin/growth?client=<id>&tab=website|seo_ai|ads|linkedin|results[&sub=seo|ai]
 */
const Website = lazy(() => import("@/pages/Website"));
const SEO = lazy(() => import("@/pages/SEO"));
const AIVisibility = lazy(() => import("@/pages/AIVisibility"));
const PaidAds = lazy(() => import("@/pages/PaidAds"));
const SocialMedia = lazy(() => import("@/pages/SocialMedia"));
const TrackingAttribution = lazy(() => import("@/pages/TrackingAttribution"));

type Tab = ServiceKey | "results";

export default function AdminGrowthSystems() {
  const [params, setParams] = useSearchParams();
  const { activeClientId, setActiveClientId } = useWorkspace();
  const [clients, setClients] = useState<ServiceClient[] | null>(null);

  useEffect(() => { loadServiceClients().then(setClients); }, []);

  const clientId = params.get("client") || (clients?.some((c) => c.id === activeClientId) ? activeClientId : clients?.[0]?.id) || null;
  const client = clients?.find((c) => c.id === clientId) || null;
  // Dec 9 2026 (Niko): every module tab is always there, so admin can monitor any client and see the modules
  // even with no client picked. Modules a client doesn't pay for are dimmed, not hidden.
  const tabs: { key: Tab; label: string; step?: number; off?: boolean }[] = useMemo(() => [
    ...SERVICES.map((s) => ({ key: s.key as Tab, label: s.label, step: s.step as number, off: !!client && !client.services.includes(s.key) })),
    { key: "results" as Tab, label: "Results" },
  ], [client]);
  const requested = params.get("tab") as Tab | null;
  const tab: Tab | null = tabs.find((t) => t.key === requested)?.key || tabs[0]?.key || null;
  const sub = params.get("sub") === "ai" ? "ai" : "seo";

  // The module pages read the active client.
  useEffect(() => { if (clientId && clientId !== activeClientId) setActiveClientId(clientId); }, [clientId, activeClientId, setActiveClientId]);

  const go = (next: Partial<{ client: string; tab: Tab; sub: string }>) => {
    const p = new URLSearchParams(params);
    if (next.client) { p.set("client", next.client); p.delete("sub"); }
    if (next.tab) { p.set("tab", next.tab); if (!next.sub) p.delete("sub"); }
    if (next.sub) p.set("sub", next.sub);
    setParams(p, { replace: true });
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <NewLightHero title="Growth Systems" subtitle="The work behind each client's services — website, search, ads and LinkedIn" />

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-white/60">
          <Building2 className="h-4 w-4" />
          <select value={clientId || ""} onChange={(e) => go({ client: e.target.value })}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white min-w-[220px]">
            {!clients && <option>Loading…</option>}
            {clients?.length === 0 && <option value="">No client workspaces yet</option>}
            {clients?.map((c) => <option key={c.id} value={c.id} className="bg-[hsl(215,35%,12%)]">{c.business_name}</option>)}
          </select>
        </label>
        <Link to="/admin/client-revenue" className="text-xs text-white/55 hover:text-white underline-offset-2 hover:underline">Client Revenue →</Link>
        {tabs.length > 0 && (
          <div className="flex flex-wrap items-end gap-2">
            {[1, 2, 0].map((step) => {
              const group = tabs.filter((t) => (t.step ?? 0) === step);
              if (!group.length) return null;
              return (
                <div key={step}>
                  <div className="text-[9px] uppercase tracking-wider text-white/40 font-semibold mb-1 px-1">
                    {step ? `Step ${step} · ${STEP_LABEL[step as 1 | 2]}` : "All steps"}
                  </div>
                  <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
                    {group.map((t) => (
                      <button key={t.key} type="button" onClick={() => go({ tab: t.key })}
                        title={t.off ? `Not on ${client?.business_name}'s plan` : undefined}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${tab === t.key ? "bg-[hsla(211,96%,60%,.2)] text-white" : t.off ? "text-white/30 hover:text-white/60" : "text-white/55 hover:text-white"}`}>
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {tab === "seo_ai" && (
          <div className="inline-flex rounded-lg p-0.5 bg-white/[0.04] border border-white/10">
            {(["seo", "ai"] as const).map((s) => (
              <button key={s} type="button" onClick={() => go({ tab: "seo_ai", sub: s })}
                className={`px-3 py-1 rounded-md text-[11px] font-semibold ${sub === s ? "bg-white/15 text-white" : "text-white/50 hover:text-white"}`}>
                {s === "seo" ? "SEO" : "AI Visibility"}
              </button>
            ))}
          </div>
        )}
      </div>

      {!client && clients && (
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/55">
          {clients.length ? "Pick a client above to open this module for them." : "No active client workspaces yet. The modules open here as soon as a client is activated."}
        </p>
      )}

      {client && tab && tab !== "results" && tabs.find((t) => t.key === tab)?.off && (
        <p className="text-[11px] text-white/45">{client.business_name} doesn't pay for this module — shown for monitoring.</p>
      )}

      {client && !client.stepsSaved && (
        <p className="text-[11px] text-amber-300/80">Steps not set on Activation Meeting (4) yet — showing {client.steps.map((n) => `Step ${n}`).join(" + ")} from the package. Set them in the client's activation · Activation Meeting (4).</p>
      )}

      {/* key = client, so each page reloads cleanly when the company changes */}
      {client && tab && activeClientId === client.id && (
        <div key={`${client.id}-${tab}-${sub}`} className="rounded-2xl bg-background text-foreground p-3 sm:p-5">
          <Suspense fallback={<p className="text-sm text-muted-foreground py-10 text-center">Loading…</p>}>
            {tab === "website" && <Website />}
            {tab === "seo_ai" && (sub === "ai" ? <AIVisibility /> : <SEO />)}
            {tab === "ads" && <PaidAds />}
            {tab === "linkedin" && <SocialMedia />}
            {tab === "results" && <TrackingAttribution />}
          </Suspense>
        </div>
      )}
    </div>
  );
}
