import { lazy, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { MapPin, Star, Phone, Navigation, Globe, Search, Sparkles, Linkedin, Share2, Megaphone, GitBranch, LayoutTemplate, LineChart, Link2, CheckCircle2, Circle, Clock } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { PageHeader, card } from "./firmUi";

import { CHANNELS, channelStatus, STATUS_CLS } from "@/lib/firmChannels";
import { useFirmDraft } from "./firmDraftHook";
const D = "—";
// Live modules: the same pages NewLight's admin Growth Systems uses, reading the active workspace (this firm).
const Website = lazy(() => import("@/pages/Website"));
const SEO = lazy(() => import("@/pages/SEO"));
const AIVisibility = lazy(() => import("@/pages/AIVisibility"));
const PaidAds = lazy(() => import("@/pages/PaidAds"));
const SocialMedia = lazy(() => import("@/pages/SocialMedia"));
const TrackingAttribution = lazy(() => import("@/pages/TrackingAttribution"));
const LIVE = [
  { k: "website", l: "Website", step: 1, C: Website }, { k: "seo", l: "SEO", step: 1, C: SEO }, { k: "ai", l: "AI Visibility", step: 1, C: AIVisibility },
  { k: "linkedin", l: "LinkedIn", step: 1, C: SocialMedia }, { k: "ads", l: "Ads & Funnels", step: 2, C: PaidAds }, { k: "results", l: "Results", step: 0, C: TrackingAttribution },
];

export default function FirmMarketing() {
  const { steps, firm } = useFirm();
  const list = CHANNELS.filter((c) => steps.includes(c.step));
  const [params, setParams] = useSearchParams();
  const { draft } = useFirmDraft(firm.id);
  const access = draft ? { ...(draft.access1 || {}), ...(draft.access2 || {}) } : null;
  const view = params.get("view") === "live" ? "live" : "plan";
  const liveTabs = LIVE.filter((t) => !t.step || steps.includes(t.step));
  const live = liveTabs.find((t) => t.k === params.get("m")) || liveTabs[0];
  const setView = (v: string, m?: string) => { const p = new URLSearchParams(params); p.set("view", v); if (m) p.set("m", m); p.delete("c"); setParams(p, { replace: true }); };
  const [k, setK] = useState(params.get("c") || list[0]?.k);
  useEffect(() => { const c = params.get("c"); if (c) setK(c); }, [params]);
  const c = list.find((x) => x.k === k) || list[0];
  if (!c) return <PageHeader title="Growth Systems" sub="Not part of this package." />;
  const a = (o: number) => `hsla(${c.hue},85%,62%,${o})`;
  const viewBar = (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
        {[{ k: "plan", l: "Channel plan" }, { k: "live", l: "Live modules" }].map((t) => (
          <button key={t.k} onClick={() => setView(t.k)} className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${view === t.k ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>{t.l}</button>
        ))}
      </div>
      {view === "live" && (
        <div className="inline-flex flex-wrap rounded-xl p-1 bg-white/[0.04] border border-white/10">
          {liveTabs.map((t) => (
            <button key={t.k} onClick={() => setView("live", t.k)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${live?.k === t.k ? "bg-white/15 text-white" : "text-white/55 hover:text-white"}`}>{t.l}</button>
          ))}
        </div>
      )}
    </div>
  );

  if (view === "live" && live) {
    const C = live.C;
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Growth Systems" sub="The same live modules NewLight works in: website, search, AI visibility, LinkedIn, ads and results." />
        {viewBar}
        <div key={`${firm.id}-${live.k}`} className="rounded-2xl bg-background text-foreground p-3 sm:p-5">
          <Suspense fallback={<p className="text-sm text-muted-foreground py-10 text-center">Loading…</p>}><C /></Suspense>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Growth Systems" sub="The marketing NewLight runs for you, channel by channel: Step One gets you found, Step Two fills the calendar." />
      {viewBar}
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {list.map((x) => (
          <button key={x.k} onClick={() => setK(x.k)} className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${x.k === c.k ? "text-white" : "border-white/10 text-white/55 hover:text-white"}`}
            style={x.k === c.k ? { borderColor: `hsla(${x.hue},85%,62%,.5)`, background: `hsla(${x.hue},85%,62%,.14)` } : undefined}>
            <x.icon className="h-3.5 w-3.5" /> {x.l}
          </button>
        ))}
      </div>

      <div className={`${card} relative overflow-hidden p-5 mb-4`}>
        <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl" style={{ background: a(0.22) }} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-xl flex items-center justify-center" style={{ background: a(0.16), boxShadow: `inset 0 0 0 1px ${a(0.35)}` }}><c.icon className="h-5 w-5" style={{ color: a(1) }} /></div>
            <div><p className="text-lg font-bold text-white">{c.l}</p><p className="text-sm text-white/55">{c.tagline}</p></div>
          </div>
          {(() => { const st = channelStatus(c.k, access); return st ? <span title={st.detail} className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${STATUS_CLS[st.tone]}`}><Clock className="h-3 w-3" /> {st.label}</span> : null; })()}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-white/45"><Link2 className="h-3 w-3" /> Needs: {c.access}</p>
      </div>

      {c.k === "gbp" && (
        <div className={`${card} p-5 mb-4 grid gap-4 md:grid-cols-[1fr_1.2fr]`}>
          <div className="rounded-xl border border-white/10 bg-white p-4 text-slate-900">
            <p className="text-lg font-semibold">{firm.business_name}</p>
            <div className="mt-1 flex items-center gap-1 text-sm text-slate-600">{D} <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> <span>({D} reviews)</span> · Financial planner</div>
            <div className="mt-3 flex gap-2">
              {[{ i: Globe, l: "Website" }, { i: Navigation, l: "Directions" }, { i: Phone, l: "Call" }].map((b) => (
                <span key={b.l} className="flex flex-col items-center gap-1 rounded-full border border-slate-200 px-3 py-2 text-[11px] text-sky-700"><b.i className="h-4 w-4" />{b.l}</span>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">Address · Hours · Phone</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-2">How customers find you</p>
            {["Searched your name", "Searched a category (e.g. \"financial advisor\")", "Found you on Maps"].map((x) => (
              <div key={x} className="mb-2"><div className="flex justify-between text-xs text-white/70"><span>{x}</span><span>{D}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"></div></div>
            ))}
          </div>
        </div>
      )}

      <p className="mb-2 text-[11px] text-white/45">These numbers fill in once the channel is connected. Live data for Website, SEO, AI Visibility, LinkedIn, Ads and Results is in <button onClick={() => setView("live")} className="text-[hsl(197,100%,68%)] hover:underline">Live modules</button>.</p>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-6 mb-4">
        {c.kpis.map((x, i) => (
          <motion.div key={x} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i }} className={`${card} p-3`}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">{x}</p>
            <p className="mt-1 text-xl font-bold text-white">{D}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${card} p-5 lg:col-span-2`}>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3">{c.table.title}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>{c.table.cols.map((h) => <th key={h} className="pb-2 text-left text-[11px] font-semibold text-white/45">{h}</th>)}</tr></thead>
              <tbody>{c.table.rows.map((r, i) => <tr key={i} className="border-t border-white/5">{r.map((v, j) => <td key={j} className="py-2.5 text-white/75">{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="mt-5 h-28 rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="text-[10px] uppercase tracking-wider text-white/40">Last 90 days</p>
            <svg viewBox="0 0 300 60" className="mt-2 h-16 w-full" preserveAspectRatio="none">
              <path d="M0 50 L300 50" stroke="rgba(255,255,255,.12)" strokeDasharray="4 4" fill="none" />
            </svg>
          </div>
        </div>
        <div className={`${card} p-5`}>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3">Setup steps</p>
          {(() => { const st = channelStatus(c.k, access); return st && <p className="mb-3 flex items-center gap-2 text-[12px] text-white/60">{st.tone === "good" || st.tone === "info" ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <Circle className="h-4 w-4 text-white/25" />} {st.detail}</p>; })()}
          <ul className="space-y-2">
            {c.checklist.map((x) => (
              <li key={x} className="flex items-center gap-2 text-sm text-white/75"><Circle className="h-3.5 w-3.5 text-white/25" /> {x}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
