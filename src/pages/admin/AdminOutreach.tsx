import { lazy, Suspense, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Navigate, useParams } from "react-router-dom";
import { getAccountScope } from "@/lib/accountScope";
import { firmText } from "@/lib/firmAdminNav";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { outreachModule } from "@/lib/outreachModules";
import ServiceWorkspace from "@/components/outreach/ServiceWorkspace";
import FirmServicePanel from "@/components/outreach/FirmServicePanel";
import ModuleStudio from "@/components/studio/ModuleStudio";
import { ModuleCompliancePanel } from "@/components/compliance/ModuleCompliancePanel";

// Dec 17 2026: each Outreach module is where NewLight runs that service for every client (ServiceWorkspace:
// board, clients, results, playbook). Inside a firm account it shows the firm its progress, work waiting for its
// approval and its numbers (FirmServicePanel), above the detailed results page.
// Inside a firm account (Dec 16 2026) each Outreach page shows the firm's real results: the same module pages
// NewLight's service team works in from admin Growth Systems, read on the firm's own rows (view only here).
const LIVE: Record<string, React.LazyExoticComponent<() => JSX.Element>> = {
  seo: lazy(() => import("@/pages/SEO")),
  "ai-visibility": lazy(() => import("@/pages/AIVisibility")),
  website: lazy(() => import("@/pages/Website")),
  "social-media": lazy(() => import("@/pages/SocialMedia")),
  ads: lazy(() => import("@/pages/PaidAds")),
  funnels: lazy(() => import("@/pages/TrackingAttribution")),
};

function FirmResults({ slug }: { slug: string }) {
  const scope = getAccountScope();
  const { activeClientId, setActiveClientId } = useWorkspace();
  // The module pages read the active client; point it at this firm (same as admin Growth Systems' picker).
  useEffect(() => { if (scope && activeClientId !== scope.clientId) setActiveClientId(scope.clientId); }, [scope, activeClientId, setActiveClientId]);
  // Dec 18 2026: edit buttons show only when NewLight set this service to "Can edit" for the firm (the database
  // refuses firm edits otherwise). View-only hides every button except tabs.
  const [canEdit, setCanEdit] = useState(false);
  useEffect(() => {
    if (!scope) return;
    (supabase as any).from("svc_client_services").select("client_access").eq("client_id", scope.clientId).eq("module", slug).maybeSingle()
      .then(({ data }: any) => setCanEdit(data?.client_access === "collaborate"));
  }, [scope?.clientId, slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const Page = LIVE[slug];
  if (!scope || !Page || activeClientId !== scope.clientId) return null;
  return (
    <div className="mb-6">
      <p className="mb-2 text-[11px] text-white/45">Kept up to date by NewLight's service team.{canEdit ? " You can make changes here." : ""}</p>
      <div className={`rounded-2xl bg-background p-3 text-foreground sm:p-5 ${canEdit ? "" : "[&_button:not([role=tab])]:hidden [&_input]:pointer-events-none [&_textarea]:pointer-events-none"}`}>
        <Suspense fallback={<p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>}><Page /></Suspense>
      </div>
    </div>
  );
}

export default function AdminOutreach() {
  const { slug } = useParams();
  const m = outreachModule(slug);
  if (!m) return <Navigate to="/admin/outreach/seo" replace />;
  const accent = (a: number) => `hsla(${m.hue},90%,62%,${a})`;
  const firm = !!getAccountScope();

  return (
    <div className="mx-auto max-w-6xl">
      <NewLightHero title={m.title} subtitle={m.tagline}>
        <span className="rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-widest"
          style={{ borderColor: accent(0.5), color: accent(1), background: accent(0.1) }}>
          Outreach · {m.step === "Step One" ? "Step One · Get Found" : "Step Two · Fill the Calendar"}
        </span>
      </NewLightHero>

      {/* Dec 18 2026 (Niko): each module stands alone: no links to the other modules from here (use the sidebar). */}
      {/* Dec 17 2026: compliance check for anything this module produces (rules + AI; Block = can't be used). */}
      <ModuleCompliancePanel key={m.slug} module={m.slug} title={m.title} />
      {!firm && <ServiceWorkspace m={m} />}
      {firm && <FirmServicePanel m={m} />}
      {/* Dec 17 2026: the module's own tools (vault, trackers, planner, video studio, funnel map, connections). */}
      <ModuleStudio m={m} />
      {firm && LIVE[m.slug] && <FirmResults slug={m.slug} />}
      {firm && <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 lg:col-span-2">
          <p className="mb-4 text-xs font-bold uppercase tracking-wider text-white/60">How it runs</p>
          <div className="grid gap-3 sm:grid-cols-4">
            {m.stages.map((s, i) => (
              <div key={s.title} className="relative rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
                  style={{ background: accent(0.25), boxShadow: `inset 0 0 0 1px ${accent(0.4)}` }}>{i + 1}</span>
                <p className="mt-3 text-sm font-bold text-white">{s.title}</p>
                <p className="mt-1 text-xs leading-5 text-white/55">{s.body}</p>
                {i < m.stages.length - 1 && <ArrowRight className="absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-white/25 sm:block" />}
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: accent(0.18), boxShadow: `inset 0 0 0 1px ${accent(0.35)}` }}>
              <m.icon className="h-5 w-5" style={{ color: accent(1) }} />
            </div>
            <p className="text-sm font-bold text-white">What's included</p>
          </div>
          <ul className="mt-4 space-y-2.5">
            {m.includes.map((x) => (
              <li key={x} className="flex items-center gap-2 text-sm text-white/75">
                <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: accent(0.9) }} /> {x}
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-5 text-white/45">{(() => { const sc = getAccountScope(); return sc ? firmText(m.description, sc.firmType, sc.name, true) : m.description; })()}</p>
        </div>
      </div>}
    </div>
  );
}
