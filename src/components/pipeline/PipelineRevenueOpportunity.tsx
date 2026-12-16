import { useEffect, useMemo, useState } from "react";
import { computeCloseRates, loadCloseRateData, type CloseRates } from "@/lib/closeRates";
import { periodAt } from "@/lib/periods";
import { isNewLightInternal } from "@/lib/newlightInternal";
import { motion, AnimatePresence, useReducedMotion, animate as fmAnimate } from "framer-motion";
import {
  TrendingUp, TrendingDown, Minus, Gauge, AlertTriangle, UserRound,
  Layers, ChevronDown, RotateCcw, Sparkles, CalendarCheck, Info,
} from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, Tooltip as RTooltip } from "recharts";
import { Slider } from "@/components/ui/slider";
import { usePipelineRevenue } from "@/hooks/usePipelineRevenue";
import { useBdrPipelineRevenue } from "@/hooks/useBdrPipelineRevenue";
import { PIPELINE_SEED_TICKET, type StageCloseRate } from "@/lib/bdrPipelineRevenue";

import { useWorkspace } from "@/contexts/WorkspaceContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  FUNNEL_STAGES, STAGE_COLOR, STAGE_LABEL, STAGE_DESCRIPTION,
  LOST_REASON_LABEL, fmtMoney, fmtPct, projectRevenue, projectRevenueLever,
  type CanonStage,
} from "@/lib/pipelineRevenue";

/**
 * ONE widget, two surfaces. `variant="admin"` renders NewLight's own pipeline
 * (leaderboard + rep capacity); `variant="client"` renders a sub-account's
 * pipeline (vertical benchmark). All maths lives in the shared compute layer.
 */
export interface PipelineRevenueOpportunityProps {
  clientId: string | null | undefined;
  variant?: "admin" | "client";
  /** Which parts to render. Omit for all (client pipeline). Admin Dashboard shows only the headline;
   *  the Statistics page shows the rest; the NewLight AI Growth Advisor shows "lost". */
  sections?: PanelSection[];
  /**
   * Where the pipeline comes from. "crm" = client-scoped crm_deals (every
   * sub-account). "bdr" = NewLight's own nl_bdr_leads pipeline (admin only).
   */
  source?: "crm" | "bdr";
  className?: string;
}


// Shared look — also used by DiscoveryNumbersPanel (Prospect mode).
export const PANEL: React.CSSProperties = {
  background:
    "linear-gradient(155deg, hsla(215,40%,11%,.92) 0%, hsla(222,42%,7%,.94) 58%, hsla(211,60%,10%,.9) 100%)",
  border: "1px solid hsla(211,96%,60%,.16)",
  boxShadow:
    "0 24px 60px -32px hsla(211,96%,50%,.55), inset 0 1px 0 hsla(211,96%,80%,.07), inset 0 -30px 60px -50px hsla(211,96%,70%,.35)",
};

export const SUBPANEL: React.CSSProperties = {
  background: "hsla(215,38%,10%,.62)",
  border: "1px solid hsla(211,96%,60%,.10)",
  boxShadow: "inset 0 1px 0 hsla(211,96%,85%,.05), inset 0 -18px 30px -30px hsla(211,96%,70%,.4)",
};

const ease = [0.22, 1, 0.36, 1] as any;

/** One deliberate top-to-bottom cascade instead of scattered arrivals. */
const CASCADE = 0.07;
const block = (i: number, reduced: boolean) => ({
  initial: reduced ? { opacity: 0 } : { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.1 + i * CASCADE, duration: 0.5, ease },
});

/** Count-up for stage numbers; instant when reduced motion is requested. */
function CountUp({ value, className, style }: { value: number; className?: string; style?: React.CSSProperties }) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) { setN(value); return; }
    const controls = fmAnimate(0, value, {
      duration: 0.9,
      ease,
      onUpdate: (v) => setN(Math.round(v)),
    });
    return () => controls.stop();
  }, [value, reduced]);
  return <span className={className} style={style}>{n}</span>;
}

/** BDR-only: one stage's overall close rate plus its reschedule-tier breakdown. */
function BdrStageRateCard({
  title, caption, stage, accent,
}: {
  title: string;
  caption: string;
  stage: StageCloseRate;
  accent: string;
}) {
  return (
    <div className="rounded-xl p-3.5" style={SUBPANEL}>
      <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold">{title}</p>
      <p className="text-3xl font-bold tabular-nums leading-none mt-2" style={{ color: accent }}>
        {stage.n ? fmtPct(stage.rate, 1) : "—"}
      </p>
      <p className="text-[10px] text-white/35 tabular-nums mt-1">
        n={stage.n}
        {stage.lowConfidence && " · low confidence"}
      </p>
      <p className="text-[11px] text-white/45 leading-snug mt-1">{caption}</p>
      <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2.5">
        {stage.byReschedule.map((t) => {
          const dim = t.n === 0 || t.lowConfidence;
          return (
            <div key={t.tier} className="flex items-center justify-between gap-2">
              <span className={`text-[11px] ${dim ? "text-white/30" : "text-white/60"}`}>{t.label}</span>
              <div className="flex items-center gap-2">
                {t.lowConfidence && (
                  <span
                    className="text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wide"
                    style={{ background: "hsla(38,92%,55%,.14)", color: "hsl(38 95% 68%)" }}
                    title={`Only ${t.n} observations — treat this rate as indicative.`}
                  >
                    low confidence · n={t.n}
                  </span>
                )}
                {!t.lowConfidence && (
                  <span className="text-[9px] text-white/30 tabular-nums">n={t.n}</span>
                )}
                <span
                  className={`text-[11px] tabular-nums font-semibold ${dim ? "text-white/30" : ""}`}
                  style={dim ? undefined : { color: accent }}
                >
                  {t.n ? fmtPct(t.rate, 1) : "—"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type PanelSection = "headline" | "funnel" | "lost" | "model" | "stages" | "showup" | "leaderboard" | "benchmark" | "winback";

export function PipelineRevenueOpportunity({
  clientId,
  variant = "client",
  source = "crm",
  className = "",
  sections,
}: PipelineRevenueOpportunityProps) {
  const show = (k: PanelSection) => !sections || sections.includes(k);
  const { isAdmin } = useWorkspace();
  const reduced = useReducedMotion();
  const [targetDraft, setTargetDraft] = useState("");
  // Dec 16 2026: the starting average ticket can be set (Admin: agency average deal value; a firm: its own).
  const [editingTicket, setEditingTicket] = useState(false);
  const [ticketDraft, setTicketDraft] = useState("");
  const saveTicket = async () => {
    const v = Number(ticketDraft);
    setEditingTicket(false);
    if (!(v > 0)) return;
    const { error } = isNewLightInternal(clientId)
      ? await (supabase as any).from("agency_settings").update({ avg_deal_value: v }).not("id", "is", null)
      : await (supabase as any).from("clients").update({ avg_deal_value: v }).eq("id", clientId);
    if (error) toast.error(error.message);
    else { toast.success("Starting average ticket saved"); refresh(); }
  };
  const [editingTarget, setEditingTarget] = useState(false);
  const crmData = usePipelineRevenue(source === "crm" ? clientId : null, {
    withBenchmark: variant === "client",
    emitRisk: true,
  });
  const bdrData = useBdrPipelineRevenue(source === "bdr" ? clientId : null);
  const { loading, model, openDeals, repNames, vertical, refresh } =
    source === "bdr" ? bdrData : crmData;
  const bdrStageRates = source === "bdr" ? bdrData.stageCloseRates : null;
  // Dec 10 2026 (Niko): NewLight's own close rate comes from the same place as Statistics → Close Rates and
  // Salesmen Performance (leads whose first meeting was booked → paid + signed), so the numbers never disagree.
  const [nlRate, setNlRate] = useState<CloseRates | null>(null);
  useEffect(() => {
    if (source !== "bdr") return;
    let off = false;
    loadCloseRateData().then((d) => { if (!off) setNlRate(computeCloseRates(d, periodAt("all"))); }).catch(() => {});
    return () => { off = true; };
  }, [source, model]);


  const baseRates = useMemo(() => (model?.stageRates ?? []).map((s) => s.rate), [model]);
  const [rates, setRates] = useState<number[]>([]);
  const [dirty, setDirty] = useState(false);
  const [showWinBacks, setShowWinBacks] = useState(false);

  useEffect(() => {
    setRates(baseRates);
    setDirty(false);
  }, [baseRates.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const [avgValueDraft, setAvgValueDraft] = useState<string>("");

  // Revenue per deal = what a won client is actually worth (average won deal, priced by the package
  // rules). Falls back to open deals that carry a value — never the $0 cold leads.
  const naturalAvg = useMemo(() => {
    if (model && model.wonCountAllTime > 0) return model.wonValueAllTime / model.wonCountAllTime;
    const rows = ((openDeals ?? []) as { value: number }[]).filter((d) => Number(d.value) > 0);
    return rows.length ? rows.reduce((s, d) => s + Number(d.value || 0), 0) / rows.length : 0;
  }, [openDeals, model?.wonValueAllTime, model?.wonCountAllTime]);

  const avgOverride = useMemo(() => {
    const n = Number(String(avgValueDraft).replace(/[^0-9.]/g, ""));
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [avgValueDraft]);

  const baseline = useMemo(
    () => (baseRates.length ? projectRevenue(openDeals as any, baseRates) : 0),
    [openDeals, baseRates],
  );

  const lever = useMemo(
    () =>
      projectRevenueLever(openDeals as any, rates.length ? rates : baseRates, {
        avgDealValueOverride: avgOverride,
        // volume needed is for what's still left to win this year
        revenueTarget: model?.targetRemaining || model?.revenueTarget || null,
        baseline,
        naturalAvgDealValue: naturalAvg,
      }),
    [openDeals, rates, baseRates, avgOverride, model?.targetRemaining, model?.revenueTarget, baseline, naturalAvg],
  );

  const projected = lever.projectedRevenue;
  const valueDirty = avgOverride !== null && Math.round(avgOverride) !== Math.round(naturalAvg);


  if (!clientId) return null;

  if (loading || !model) {
    return (
      <div className={`rounded-2xl p-6 ${className}`} style={PANEL}>
        <div className="h-5 w-56 rounded bg-white/[0.06] animate-pulse" />
        <div className="h-11 w-72 rounded bg-white/[0.05] animate-pulse mt-4" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { weighted, coverageRatio, revenueTarget, targetRemaining, buckets, stageRates, lostBreakdown, lostTotal, lostDeltaReliable } = model;
  const bucket = (s: CanonStage) => buckets.find((b) => b.stage === s)!;
  const lastTrend = model.trend[model.trend.length - 1];
  const prevTrend = model.trend[model.trend.length - 2];
  const trendDelta = lastTrend && prevTrend ? lastTrend.closeRate - prevTrend.closeRate : 0;

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease }}
      className={`rounded-2xl overflow-hidden relative prv-grain ${className}`}
      style={PANEL}
    >
      {/* ── headline ── */}
      {show("headline") && (<>
      <div className="p-5 sm:p-6 pb-4 relative">
        <div
          className="absolute inset-x-0 top-0 h-px"
          style={{ background: "linear-gradient(90deg, transparent, hsla(211,96%,70%,.5), transparent)" }}
        />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.18em] text-white/40 font-semibold flex items-center gap-1.5">
              <Sparkles className="h-3 w-3" style={{ color: "hsl(var(--nl-sky))" }} />
              Pipeline Revenue Opportunity
            </p>
            <div className="relative mt-2">
              {!reduced && <span className="prv-halo" aria-hidden />}
              <div className="relative overflow-hidden">
                {!reduced && <span className="prv-scan" aria-hidden />}
                <div
                  className="relative flex items-baseline gap-1.5 flex-wrap text-[2rem] sm:text-[2.6rem] leading-none font-bold tabular-nums"
                  style={{
                    backgroundImage:
                      "linear-gradient(120deg, hsl(var(--nl-ice)), hsl(var(--nl-sky)) 55%, hsl(var(--nl-electric)))",
                    WebkitBackgroundClip: "text",
                    backgroundClip: "text",
                    color: "transparent",
                    filter: "drop-shadow(0 2px 18px hsla(211,96%,60%,.35))",
                  }}
                >
                  {source === "bdr" ? (
                    <motion.span
                      key={`open-${Math.round(model.openValue)}`}
                      initial={{ opacity: 0, y: reduced ? 0 : 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, ease, delay: 0.15 }}
                    >
                      {fmtMoney(model.openValue)}
                    </motion.span>
                  ) : (
                    <>
                  <motion.span
                    key={`lo-${Math.round(weighted.low)}`}
                    initial={{ opacity: 0, y: reduced ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, ease, delay: 0.15 }}
                  >
                    {fmtMoney(weighted.low)}
                  </motion.span>
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.55 }}
                    transition={{ duration: 0.4, delay: 0.38 }}
                  >
                    –
                  </motion.span>
                  <motion.span
                    key={`hi-${Math.round(weighted.high)}`}
                    initial={{ opacity: 0, y: reduced ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, ease, delay: 0.5 }}
                  >
                    {fmtMoney(weighted.high)}
                  </motion.span>
                    </>
                  )}
                </div>
              </div>
            </div>
            {source === "bdr" ? (
              <p className="text-[11px] text-white/45 mt-1.5">
                {(bucket("warm").count + bucket("hot").count)} leads in Warm + Hot × {fmtMoney(bdrData.ticket?.value ?? PIPELINE_SEED_TICKET)} average ticket
                {" "}· {bdrData.ticket?.wins ? `adjusted by ${bdrData.ticket.wins} closed deal${bdrData.ticket.wins === 1 ? "" : "s"}` : "starting average — adjusts as deals close"}
                {isAdmin && !bdrData.ticket?.wins && (editingTicket ? (
                  <span className="inline-flex items-center gap-1 ml-1.5">
                    <input autoFocus value={ticketDraft} onChange={(e) => setTicketDraft(e.target.value.replace(/[^0-9.]/g, ""))}
                      onKeyDown={(e) => { if (e.key === "Enter") saveTicket(); if (e.key === "Escape") setEditingTicket(false); }}
                      placeholder="25000" className="w-20 bg-transparent border-b border-white/25 text-[11px] text-white/90 outline-none tabular-nums" />
                    <button className="text-white/70 hover:text-white" onClick={saveTicket}>Save</button>
                  </span>
                ) : (
                  <button className="ml-1.5 underline decoration-dotted underline-offset-2 hover:text-white/80" onClick={() => { setTicketDraft(""); setEditingTicket(true); }}>change</button>
                ))}
              </p>
            ) : (
            <p className="text-[11px] text-white/45 mt-1.5">
              Weighted pipeline value · {fmtMoney(model.openValue)} open across{" "}
              {buckets.filter((b) => b.stage !== "won" && b.stage !== "lost").reduce((s, b) => s + b.count, 0)}{" "}
              live deals · range reflects sample size, not a guess
            </p>
            )}
          </div>

          <div className="flex items-stretch gap-2.5">
            {coverageRatio != null && (
              <StatTile
                icon={Gauge}
                label="Coverage"
                value={`${coverageRatio.toFixed(2)}×`}
                sub={`vs ${fmtMoney(targetRemaining!)} left of ${fmtMoney(revenueTarget!)} target`}
                tone={coverageRatio >= 3 ? "good" : coverageRatio >= 1.5 ? "warn" : "bad"}
              />
            )}
            {revenueTarget != null && targetRemaining === 0 && (
              <StatTile icon={Gauge} label="Revenue target" value="Reached" sub={`${fmtMoney(revenueTarget)} this year`} tone="good" />
            )}
            {revenueTarget == null && isAdmin && (
              <div id="revenue-target" className="rounded-xl px-3.5 py-2.5 min-w-[150px] scroll-mt-24" style={SUBPANEL}>
                <p className="text-[9px] uppercase tracking-wider text-white/35 font-semibold flex items-center gap-1">
                  <Gauge className="h-3 w-3" /> Revenue target
                </p>
                {editingTarget ? (
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      autoFocus
                      value={targetDraft}
                      onChange={(e) => setTargetDraft(e.target.value.replace(/[^0-9.]/g, ""))}
                      placeholder="250000"
                      className="w-full bg-transparent border-b border-white/20 text-sm text-white/90 outline-none tabular-nums"
                    />
                    <button
                      className="text-[10px] text-white/60 hover:text-white"
                      onClick={async () => {
                        const v = Number(targetDraft);
                        if (!(v > 0)) { setEditingTarget(false); return; }
                        const { error } = isNewLightInternal(clientId)
                          ? await (supabase as any).from("agency_settings").update({ revenue_target: v }).not("id", "is", null)
                          : await (supabase as any).from("clients").update({ revenue_target: v }).eq("id", clientId);
                        if (error) toast.error(error.message);
                        else { toast.success("Revenue target set"); refresh(); }
                        setEditingTarget(false);
                      }}
                    >Save</button>
                  </div>
                ) : (
                  <button
                    className="text-[13px] text-white/55 hover:text-white/90 mt-1 underline decoration-dotted underline-offset-4"
                    onClick={() => setEditingTarget(true)}
                  >Set a target</button>
                )}
                <p className="text-[10px] text-white/30 mt-0.5">unlocks coverage ratio</p>
              </div>
            )}
            <StatTile
              icon={nlRate ? Minus : trendDelta > 0.005 ? TrendingUp : trendDelta < -0.005 ? TrendingDown : Minus}
              label="Close rate"
              // Real rates only (Dec 9 2026): "—" until at least one booked lead is decided.
              value={nlRate ? (nlRate.wonOfBooked.pct == null ? "—" : fmtPct(nlRate.wonOfBooked.pct, 1)) : model.bookedClose.decided ? fmtPct(model.bookedClose.rate, 1) : "—"}
              sub={nlRate
                ? (nlRate.booked ? `All time · first booked meeting → paid + signed · ${nlRate.wonOfBooked.num} of ${nlRate.booked} booked leads` : "No booked leads yet")
                : model.bookedClose.decided
                ? `All time · first booked meeting → won · ${model.bookedClose.won} of ${model.bookedClose.decided} decided${model.bookedClose.open ? ` · ${model.bookedClose.open} in progress` : ""} · ${trendDelta >= 0 ? "+" : ""}${(trendDelta * 100).toFixed(1)}pt vs last wk`
                : `No booked leads decided yet${model.bookedClose.open ? ` · ${model.bookedClose.open} in progress` : ""}`}
              tone={nlRate ? undefined : !model.bookedClose.decided ? undefined : trendDelta >= 0 ? "good" : "bad"}
            />
          </div>
        </div>

        {/* 8-week sparkline */}
        {model.trend.some((t) => t.cold + t.warm + t.hot + t.won + t.lost > 0) && (
          <div className="h-14 mt-4 -mx-1 prv-spark">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={model.trend} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                <defs>
                  <linearGradient id="prvTrend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--nl-sky))" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="hsl(var(--nl-sky))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <RTooltip
                  cursor={{ stroke: "hsla(211,96%,70%,.25)" }}
                  contentStyle={{
                    background: "hsl(222 38% 7%)",
                    border: "1px solid hsla(211,96%,60%,.2)",
                    borderRadius: 10,
                    fontSize: 11,
                  }}
                  formatter={(v: any, k: any) => [k === "closeRate" ? fmtPct(Number(v), 1) : v, k]}
                  labelFormatter={(l: any, p: any) => p?.[0]?.payload?.label ?? ""}
                />
                <Area
                  type="monotone"
                  dataKey="closeRate"
                  stroke="hsl(var(--nl-sky))"
                  strokeWidth={2}
                  fill="url(#prvTrend)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      </>)}

      {/* ── funnel ── */}
      {show("funnel") && (<>
      <div className="px-5 sm:px-6 pb-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {FUNNEL_STAGES.map((s, i) => {
          const b = bucket(s);
          const total = Math.max(1, buckets.filter((x) => x.stage !== "lost").reduce((a, x) => a + x.count, 0));
          return (
            <motion.div
              key={s}
              {...block(1 + i * 0.5, !!reduced)}
              className="rounded-xl p-3.5 relative overflow-hidden prv-grain"
              style={SUBPANEL}
              title={STAGE_DESCRIPTION[s]}
            >
              <div
                className="absolute left-0 top-0 bottom-0 w-[3px]"
                style={{ background: STAGE_COLOR[s] }}
              />
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: STAGE_COLOR[s] }}>
                  {STAGE_LABEL[s]}
                </span>
                {s === "won" && (
                  <span className="text-[9px] text-white/35 uppercase tracking-wide">all-time</span>
                )}
              </div>
              <CountUp value={b.count} className="block text-2xl font-bold text-white/90 tabular-nums mt-1.5" />
              <p className="text-[11px] text-white/45 tabular-nums">{fmtMoney(b.value)}</p>
              <div className="mt-2 h-1 rounded-full overflow-hidden bg-white/[0.05]">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${(b.count / total) * 100}%` }}
                  transition={{ duration: 0.7, ease }}
                  style={{ background: STAGE_COLOR[s], height: "100%" }}
                />
              </div>
            </motion.div>
          );
        })}
      </div>
      </>)}

      {/* ── lost breakdown ── */}
      {show("lost") && (<>
      <motion.div {...block(3, !!reduced)} className="px-5 sm:px-6 pb-5">
        <div className="rounded-xl p-3.5" style={SUBPANEL}>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: STAGE_COLOR.lost }}>
              Lost · why we're losing
            </span>
            <span className="text-[11px] text-white/40 tabular-nums">{lostTotal} deals</span>
          </div>
          {lostTotal === 0 ? (
            <p className="text-[11px] text-white/35">
              No deals marked lost yet. Use “Mark Lost” on a deal to start tracking loss reasons.
            </p>
          ) : (
            <div className="space-y-1.5">
              {lostBreakdown.map((r) => (
                <div key={r.reason} className="flex items-center gap-2.5">
                  <span className="text-[11px] text-white/60 w-[110px] shrink-0">
                    {LOST_REASON_LABEL[r.reason] || r.reason}
                  </span>
                  <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-white/[0.05]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${r.share * 100}%` }}
                      transition={{ duration: 0.6, ease }}
                      style={{ background: STAGE_COLOR.lost, height: "100%", opacity: 0.75 }}
                    />
                  </div>
                  <span className="text-[11px] text-white/55 tabular-nums w-10 text-right">
                    {fmtPct(r.share, 1)}
                  </span>
                  <span
                    className="text-[10px] tabular-nums w-14 text-right"
                    style={{
                      color:
                        lostDeltaReliable && r.deltaPoints > 0.5
                          ? "hsl(0 68% 62%)"
                          : lostDeltaReliable && r.deltaPoints < -0.5
                            ? "hsl(152 62% 55%)"
                            : "hsl(0 0% 100% / .3)",
                    }}
                  >
                    {!lostDeltaReliable ? "–" : <>
                      {r.deltaPoints > 0.5 ? "▲" : r.deltaPoints < -0.5 ? "▼" : "–"}{" "}
                      {Math.abs(r.deltaPoints) >= 0.5 ? `${Math.abs(r.deltaPoints).toFixed(0)}pt` : ""}
                    </>}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
      </>)}

      {/* ── interactive close-rate model ── */}
      {show("model") && (<>
      <motion.div {...block(4, !!reduced)} className="px-5 sm:px-6 pb-5">
        <div className="rounded-xl p-4" style={SUBPANEL}>
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <span className="text-[10px] uppercase tracking-wider text-white/45 font-semibold flex items-center gap-1.5">
              <Layers className="h-3 w-3" /> Stage close rates · drag to model
            </span>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-[9px] uppercase tracking-wider text-white/35">Projected</p>
                <motion.p
                  className="text-lg font-bold tabular-nums leading-none"
                  style={{ color: dirty || valueDirty ? "hsl(var(--nl-gold))" : "hsl(var(--nl-sky))" }}
                  animate={{ scale: dirty || valueDirty ? [1, 1.04, 1] : 1 }}
                  transition={{ duration: 0.25 }}
                >
                  {fmtMoney(projected)}
                </motion.p>
              </div>
              {(dirty || valueDirty) && (
                <button
                  onClick={() => {
                    setRates(baseRates);
                    setDirty(false);
                    setAvgValueDraft("");
                  }}

                  className="text-[10px] text-white/45 hover:text-white/80 inline-flex items-center gap-1"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              )}
            </div>
          </div>

          {/* revenue lever — second modelling input */}
          <div className="mb-4 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <label
                htmlFor="prv-avg-value"
                className="text-[10px] uppercase tracking-wider text-white/45 font-semibold"
              >
                Revenue per deal · drag to model
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-white/40">$</span>
                <input
                  id="prv-avg-value"
                  inputMode="numeric"
                  value={avgValueDraft}
                  placeholder={Math.round(naturalAvg).toString()}
                  onChange={(e) => setAvgValueDraft(e.target.value.replace(/[^0-9.]/g, ""))}
                  className="w-28 rounded-md bg-white/[0.05] px-2 py-1 text-[12px] tabular-nums text-white/85 outline-none focus:ring-1 focus:ring-white/20"
                />
              </div>
            </div>
            <Slider
              className="mt-3 prv-slider"
              value={[Math.round(lever.avgDealValue)]}
              min={0}
              max={Math.max(Math.round(naturalAvg * 3), 250000)}
              step={100}
              onValueChange={([v]) => setAvgValueDraft(String(v))}
            />
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { k: "Avg deal value", v: fmtMoney(lever.avgDealValue) },
                { k: "Won clients needed", v: lever.wonClientsNeeded.toLocaleString() },
                { k: "Appointments needed", v: lever.appointmentsNeeded.toLocaleString() },
              ].map((m) => (
                <div key={m.k} className="rounded-md bg-white/[0.03] px-2.5 py-2">
                  <p className="text-[9px] uppercase tracking-wider text-white/35">{m.k}</p>
                  <p className="text-[13px] font-semibold tabular-nums text-white/85 leading-tight mt-0.5">
                    {m.v}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-white/35">
              Volume needed to{" "}
              {model.revenueTarget
                ? model.targetRemaining
                  ? `close the ${fmtMoney(model.targetRemaining)} still left of your ${fmtMoney(model.revenueTarget)} target this year`
                  : `match the projection above — this year's ${fmtMoney(model.revenueTarget)} target is already reached`
                : "reach the projection above"}
              , at the current stage close rates.
            </p>
          </div>


          <div className="space-y-3.5">
            {stageRates.map((sr, i) => (
              <div key={`${sr.from}-${sr.to}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] text-white/65 font-medium">
                    {STAGE_LABEL[sr.from]} → {STAGE_LABEL[sr.to]}
                  </span>
                  <div className="flex items-center gap-2">
                    {sr.lowConfidence && (
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wide"
                        style={{ background: "hsla(38,92%,55%,.14)", color: "hsl(38 95% 68%)" }}
                        title={`Only ${sr.sampleSize} observations — treat this rate as indicative.`}
                      >
                        low confidence · n={sr.sampleSize}
                      </span>
                    )}
                    {!sr.lowConfidence && (
                      <span className="text-[9px] text-white/30 tabular-nums">n={sr.sampleSize}</span>
                    )}
                    <span className="text-[11px] tabular-nums font-semibold" style={{ color: STAGE_COLOR[sr.to] }}>
                      {fmtPct(rates[i] ?? sr.rate, 1)}
                    </span>
                  </div>
                </div>
                <Slider
                  className="mt-2 prv-slider"
                  value={[Math.round((rates[i] ?? sr.rate) * 100)]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={([v]) => {
                    setRates((prev) => {
                      const next = [...(prev.length ? prev : baseRates)];
                      next[i] = v / 100;
                      return next;
                    });
                    setDirty(true);
                  }}
                />
                {sr.signal && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`mt-2 flex items-start gap-2 rounded-lg px-2.5 py-1.5 ${sr.signal.kind === "systemic" ? "prv-systemic" : ""}`}
                    style={{
                      background:
                        sr.signal.kind === "systemic" ? "hsla(0,68%,58%,.10)" : "hsla(38,92%,55%,.10)",
                      border: `1px solid ${sr.signal.kind === "systemic" ? "hsla(0,68%,58%,.28)" : "hsla(38,92%,55%,.28)"}`,
                    }}
                  >
                    <AlertTriangle
                      className="h-3 w-3 mt-0.5 shrink-0"
                      style={{ color: sr.signal.kind === "systemic" ? "hsl(0 72% 66%)" : "hsl(38 95% 65%)" }}
                    />
                    <div className="min-w-0">
                      <span
                        className="text-[10px] font-semibold uppercase tracking-wide"
                        style={{ color: sr.signal.kind === "systemic" ? "hsl(0 72% 70%)" : "hsl(38 95% 68%)" }}
                      >
                        {sr.signal.headline}
                      </span>
                      <p className="text-[11px] text-white/55 leading-snug">
                        {sr.signal.kind === "salesman"
                          ? sr.signal.detail.replace(
                              /\d+ reps? (is|are)/,
                              sr.signal.reps.map((r) => repNames[r] || "A rep").join(", ") + " is",
                            )
                          : sr.signal.detail}
                      </p>
                    </div>
                  </motion.div>
                )}
              </div>
            ))}
          </div>
        </div>
      </motion.div>
      </>)}

      {/* ── BDR only: multi-stage, reschedule-stratified close rates ── */}
      {show("stages") && (<>
      {source === "bdr" && bdrStageRates && (
        <motion.div {...block(5, !!reduced)} className="px-5 sm:px-6 pb-5 grid gap-2.5 lg:grid-cols-3">
          <BdrStageRateCard
            title="First Meeting Close Rate"
            caption="Booked discovery call → real pipeline progress"
            stage={bdrStageRates.firstMeeting}
            accent="hsl(var(--nl-sky))"
          />
          <BdrStageRateCard
            title="Second Meeting Close Rate"
            caption="Close-prep call → won"
            stage={bdrStageRates.secondMeeting}
            accent="hsl(var(--nl-cyan))"
          />
          <div className="rounded-xl p-3.5" style={SUBPANEL}>
            <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold">
              Final Close Rate
            </p>
            <p
              className="text-3xl font-bold tabular-nums leading-none mt-2"
              style={{ color: "hsl(152 62% 55%)" }}
            >
              {bdrStageRates.finalClose.n ? fmtPct(bdrStageRates.finalClose.rate, 1) : "—"}
            </p>
            <p className="text-[10px] text-white/35 tabular-nums mt-1">
              n={bdrStageRates.finalClose.n}
              {bdrStageRates.finalClose.lowConfidence && " · low confidence"}
            </p>
            <p className="text-[11px] text-white/45 leading-snug mt-2">
              Main close rate: first booked meeting → won client, decided leads only. Not split by
              reschedules — onboarding (Form 3) has no reschedule flow yet.
            </p>
          </div>
        </motion.div>
      )}
      </>)}

      {/* ── show-up rate ── */}
      {show("showup") && (<>
      <motion.div {...block(5, !!reduced)} className="px-5 sm:px-6 pb-5 grid gap-2.5 sm:grid-cols-2">
        {model.showUp.map((s) => (
          <div key={s.label} className="rounded-xl p-3.5 flex items-center gap-3.5" style={SUBPANEL}>
            <CalendarCheck className="h-4 w-4 shrink-0" style={{ color: "hsl(var(--nl-cyan))" }} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">{s.label}</p>
              <p className="text-[11px] text-white/50 mt-0.5">
                <span className="text-white/85 font-semibold tabular-nums">{s.booked}</span> booked ·{" "}
                <span className="text-white/85 font-semibold tabular-nums">{s.attended}</span> attended
                {s.missed > 0 && <> · <span className="text-white/85 font-semibold tabular-nums">{s.missed}</span> missed</>}
                {s.pending > 0 && <> · <span className="font-semibold tabular-nums" style={{ color: "hsl(38 95% 65%)" }}>{s.pending}</span> outcome not logged / upcoming</>}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[9px] uppercase tracking-wider text-white/35">Show-up</p>
              <p
                className="text-lg font-bold tabular-nums leading-none"
                style={{ color: s.attended + s.missed === 0 ? "hsl(0 0% 100% / .3)" : s.rate >= 0.7 ? "hsl(152 62% 55%)" : "hsl(38 95% 65%)" }}
              >
                {s.attended + s.missed ? fmtPct(s.rate, 1) : "—"}
              </p>
            </div>
          </div>
        ))}
      </motion.div>
      </>)}

      {/* ── admin: leaderboard + capacity ── */}
      {show("leaderboard") && (<>
      {variant === "admin" && model.reps.length > 0 && (
        <div className="px-5 sm:px-6 pb-5">
          <div className="rounded-xl p-4" style={SUBPANEL}>
            <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold flex items-center gap-1.5 mb-3">
              <UserRound className="h-3 w-3" /> Salesman close rate & capacity
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-xs [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap [&_th+th]:pl-4 [&_td+td]:pl-4">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-white/35">
                    <th className="pb-2 font-semibold">Rep</th>
                    <th className="pb-2 font-semibold text-right">Close rate</th>
                    <th className="pb-2 font-semibold text-right">Active load</th>
                    <th className="pb-2 font-semibold text-right">Open value</th>
                    <th className="pb-2 font-semibold text-right">Won</th>
                  </tr>
                </thead>
                <tbody>
                  {model.reps.map((r, i) => (
                    <motion.tr
                      key={r.userId}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.04 }}
                      className="border-t border-white/[0.05]"
                    >
                      <td className="py-2 text-white/80">{repNames[r.userId] || `Rep ${r.userId.slice(0, 6)}`}</td>
                      <td className="py-2 text-right tabular-nums font-semibold" style={{ color: "hsl(var(--nl-sky))" }}>
                        {r.closeSample ? fmtPct(r.closeRate, 1) : "—"}
                        {r.lowConfidence && <span className="text-white/30 font-normal"> ·n={r.closeSample}</span>}
                      </td>
                      <td className="py-2 text-right tabular-nums text-white/70">{r.activeDeals}</td>
                      <td className="py-2 text-right tabular-nums text-white/70">{fmtMoney(r.openValue)}</td>
                      <td className="py-2 text-right tabular-nums" style={{ color: STAGE_COLOR.won }}>
                        {fmtMoney(r.wonValue)}
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[10px] text-white/30 mt-2.5 flex items-start gap-1.5">
              <Info className="h-3 w-3 mt-px shrink-0" />
              Check active load before reading a low close rate as a skill problem — an overloaded rep
              converts worse for capacity reasons, not ability.
            </p>
          </div>
        </div>
      )}
      </>)}

      {/* ── client: vertical benchmark (hidden unless the peer group is real) ── */}
      {show("benchmark") && (<>
      {variant === "client" && model.benchmark && (
        <div className="px-5 sm:px-6 pb-5">
          <div className="rounded-xl p-4" style={SUBPANEL}>
            <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-3">
              You vs {vertical} average · {model.benchmarkPeers} comparable accounts
            </p>
            <div className="space-y-2.5">
              {model.benchmark.map((b) => {
                const diff = b.self - b.vertical;
                return (
                  <div key={b.stage} className="flex items-center gap-2.5">
                    <span className="text-[11px] text-white/60 w-14 shrink-0">{STAGE_LABEL[b.stage]}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-white/[0.05] relative overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, b.self * 100)}%` }}
                        transition={{ duration: 0.6, ease }}
                        className="h-full"
                        style={{ background: "hsl(var(--nl-sky))" }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-px"
                        style={{ left: `${Math.min(100, b.vertical * 100)}%`, background: "hsla(0,0%,100%,.55)" }}
                        title={`Vertical average ${fmtPct(b.vertical)}`}
                      />
                    </div>
                    <span className="text-[11px] tabular-nums w-10 text-right text-white/70">{fmtPct(b.self)}</span>
                    <span
                      className="text-[10px] tabular-nums w-14 text-right"
                      style={{ color: diff >= 0 ? "hsl(152 62% 55%)" : "hsl(0 68% 62%)" }}
                    >
                      {diff >= 0 ? "+" : ""}
                      {(diff * 100).toFixed(0)}pt
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      </>)}

      {/* ── win-back candidates ── */}
      {show("winback") && (<>
      {model.winBacks.length > 0 && (
        <div className="px-5 sm:px-6 pb-5">
          <button
            onClick={() => setShowWinBacks((v) => !v)}
            className="w-full rounded-xl px-4 py-3 flex items-center justify-between text-left transition-colors hover:bg-white/[0.03]"
            style={SUBPANEL}
          >
            <span className="text-[11px] text-white/65 font-medium">
              <span className="font-bold" style={{ color: "hsl(var(--nl-gold))" }}>
                {model.winBacks.length}
              </span>{" "}
              win-back candidates ·{" "}
              {fmtMoney(model.winBacks.reduce((s, w) => s + w.value, 0))} lost to price or timing 60+ days ago
            </span>
            <motion.span animate={{ rotate: showWinBacks ? 180 : 0 }} transition={{ duration: 0.25 }}>
              <ChevronDown className="h-4 w-4 text-white/40" />
            </motion.span>
          </button>
          <AnimatePresence initial={false}>
            {showWinBacks && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={reduced ? { duration: 0.2 } : { type: "spring", stiffness: 260, damping: 26, mass: 0.7 }}
                className="overflow-hidden"
              >
                <div className="mt-2 space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {model.winBacks.slice(0, 25).map((w) => (
                    <motion.div
                      key={w.id}
                      whileHover={reduced ? undefined : { y: -2, transition: { type: "spring", stiffness: 400, damping: 24 } }}
                      className="rounded-lg px-3 py-2 flex items-center gap-3 text-[11px] hover:border-white/10"
                      style={SUBPANEL}
                    >
                      <span className="text-white/80 truncate flex-1">{w.name}</span>
                      <span className="text-white/40">{LOST_REASON_LABEL[w.reason] || w.reason}</span>
                      <span className="text-white/35 tabular-nums">{w.daysAgo}d ago</span>
                      <span className="tabular-nums font-semibold" style={{ color: "hsl(var(--nl-gold))" }}>
                        {fmtMoney(w.value)}
                      </span>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
      </>)}
    </motion.section>
  );
}

export function StatTile({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: any;
  label: string;
  value: string;
  sub: string;
  tone?: "good" | "warn" | "bad";
}) {
  const color =
    tone === "good" ? "hsl(152 62% 55%)" : tone === "warn" ? "hsl(38 95% 65%)" : tone === "bad" ? "hsl(0 68% 62%)" : "hsla(0,0%,100%,.55)";
  return (
    <div className="rounded-xl px-3.5 py-2.5 min-w-[124px]" style={SUBPANEL}>
      <p className="text-[9px] uppercase tracking-wider text-white/35 font-semibold flex items-center gap-1">
        <Icon className="h-3 w-3" /> {label}
      </p>
      <p className="text-xl font-bold tabular-nums leading-tight mt-0.5" style={{ color }}>
        {value}
      </p>
      <p className="text-[10px] text-white/35">{sub}</p>
    </div>
  );
}

export default PipelineRevenueOpportunity;
