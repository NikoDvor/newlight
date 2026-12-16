import { lazy, Suspense, useEffect } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { getAccountScope } from "@/lib/accountScope";
import { firmText } from "@/lib/firmAdminNav";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { motion } from "framer-motion";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { OUTREACH_MODULES, outreachModule } from "@/lib/outreachModules";

// Display only: no data, no backend, no actions.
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
  const Page = LIVE[slug];
  if (!scope || !Page || activeClientId !== scope.clientId) return null;
  return (
    <div className="mb-6">
      <p className="mb-2 text-[11px] text-white/45">Kept up to date by NewLight's service team.</p>
      <div className="rounded-2xl bg-background p-3 text-foreground sm:p-5">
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
  const siblings = OUTREACH_MODULES.filter((x) => x.step === m.step);

  return (
    <div className="mx-auto max-w-6xl">
      <NewLightHero title={m.title} subtitle={m.tagline}>
        <span className="rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-widest"
          style={{ borderColor: accent(0.5), color: accent(1), background: accent(0.1) }}>
          Outreach · {m.step}
        </span>
      </NewLightHero>

      <div className="mb-6 flex flex-wrap gap-2">
        {siblings.map((s) => {
          const on = s.slug === m.slug;
          return (
            <Link key={s.slug} to={`/admin/outreach/${s.slug}`}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${on ? "text-white" : "border-white/10 text-white/60 hover:text-white hover:bg-white/[0.06]"}`}
              style={on ? { borderColor: accent(0.5), background: accent(0.15) } : undefined}>
              <s.icon className="h-3.5 w-3.5" /> {s.title}
            </Link>
          );
        })}
      </div>

      {getAccountScope() && LIVE[m.slug] ? <FirmResults slug={m.slug} /> : <div className="grid gap-4 sm:grid-cols-3">
        {m.kpis.map((k, i) => (
          <motion.div key={k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}
            className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl" style={{ background: accent(0.25) }} />
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/55">{k}</p>
            <p className="mt-2 text-3xl font-bold text-white">—</p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full w-1/3 rounded-full" style={{ background: `linear-gradient(90deg, ${accent(0.3)}, ${accent(0.9)})` }} />
            </div>
          </motion.div>
        ))}
      </div>}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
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
      </div>
    </div>
  );
}
