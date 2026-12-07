import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CheckCircle2, Infinity as InfinityIcon, Gem, Rocket, RotateCcw, Send, Target, TrendingUp, Users, Wallet, X, Zap } from "lucide-react";
import type { useDiscoveryNumbers } from "@/hooks/useDiscoveryNumbers";
import { usePackageDefaults } from "@/components/packages/PlanPreview";
import { PACKAGE_ORDER, buildPlan, defaultPrices, type PackageKey } from "@/lib/packages";
import GrowthTree from "./GrowthTree";
import ContentBar from "@/components/layout/ContentBar";
import { C, CountUp, Delta, GlowSlider, Kick, MiniInput, SaveDot, glass, glassSoft, money, moneyShort, numFmt, pct } from "./kit";

type Calc = ReturnType<typeof useDiscoveryNumbers>;
const ease = [0.22, 1, 0.36, 1] as any;

/** Page 2 — what the prospect sees when you share your screen. No script text here. */
export default function CalculationsView({ calc, title, onBack }: { calc: Calc; title: string; onBack: () => void }) {
  const { result, model: m, setM, resetModel, dirty, proj, inputs, set, base } = calc;
  const [showValue, setShowValue] = useState(false);
  const [plan, setPlan] = useState<PlanSnap | null>(null);
  const snap = (): PlanSnap => ({
    leads: m.leads, closeRate: m.closeRate, ticket: m.ticket, current: cur ?? 0,
    clients: proj.modelClients, revenue: proj.modelRevenue, todayRevenue: result.newRevenue ?? 0,
    ltv: calc.ltv.plan, ltvToday: calc.ltv.today, ltvYears: calc.ltv.years, ltvRetention: calc.ltv.retention,
    before: { leads: base.leads, closeRate: base.closeRate, ticket: base.ticket, clients: result.newClients ?? 0 },
  });
  const planStale = !!plan && (Math.round(plan.leads) !== Math.round(m.leads) || Math.abs(plan.closeRate - m.closeRate) > 0.0005 || Math.round(plan.ticket) !== Math.round(m.ticket));
  const submitPlan = () => {
    setPlan(snap());
    setTimeout(() => document.getElementById("calc-plan")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  };
  // No goal on this page: everything is "what the plan adds" vs. today's pace, from their numbers and the sliders.
  const cur = result.currentRevenue;
  const today = result.newRevenue ?? 0;
  const lift = proj.modelRevenue - today;
  const multiple = today > 0 ? proj.modelRevenue / today : null;
  const target = inputs.their_number ?? null;
  const targetMax = Math.max(100000, Math.round((Math.max(target || 0, proj.modelRevenue) * 1.5) / 10000) * 10000);
  const missing = result.missing; // the goal is optional and never listed


  const moves = [
    { k: "Double the leads", icon: Rocket, run: () => setM({ leads: Math.max(1, Math.round(m.leads * 2)) }) },
    { k: "+5% close rate", icon: Target, run: () => setM({ closeRate: Math.min(1, m.closeRate + 0.05) }) },
    { k: "Avg client +20%", icon: TrendingUp, run: () => setM({ ticket: Math.round(m.ticket * 1.2) }) },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl pb-40">
      {/* top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={onBack} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm text-white/60 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Script
        </button>
        <SaveDot state={calc.saveState} practice={calc.practice} />
      </div>
      <div className="mt-1">
        <Kick color={C.sky}>Growth map</Kick>
        <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{title}</h1>
      </div>

      {/* hero */}
      <motion.section className={`${glass} relative mt-4 overflow-hidden p-5 sm:p-7`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }}>
        <span className="calc-sheen" aria-hidden />
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-40 blur-3xl calc-pulse" style={{ background: "radial-gradient(circle, hsla(197,100%,55%,.55), transparent 65%)" }} aria-hidden />
        <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <Kick>New revenue this plan brings in · per year</Kick>
            <CountUp value={proj.modelRevenue} format={money}
              className="mt-2 block text-[44px] font-black leading-none tabular-nums sm:text-[64px]"
              style={{ backgroundImage: "linear-gradient(120deg, hsl(205,100%,96%), hsl(197,100%,62%) 55%, hsl(217,90%,62%))", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 4px 24px hsla(197,100%,55%,.45))" }} />
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/55">
              {missing.length ? `Add ${missing.join(", ")} on the script page` : <>
                <Delta now={proj.modelRevenue} before={today} format={money} />
                <span>Today's pace adds <b className="text-white/85">{money(today)}</b> a year</span>
              </>}
            </div>
          </div>
          <Multiple multiple={multiple} />
        </div>
        <div className="grid-preserve relative mt-6 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <Stat icon={Wallet} label="Average client" value={result.avgTicket} f={money} sub="per year" color={C.sky} />
          <Stat icon={Target} label="Close rate" value={result.closeRate} f={(n) => pct(n)} sub={inputs.leads_per_client ? `1 in ${numFmt(inputs.leads_per_client, 1)} leads` : ""} color={C.blue} />
          <Stat icon={Users} label="Today's pace" value={result.newRevenue} f={money} sub={`${numFmt(result.newClients, 1)} new clients / yr`} color={C.green} />
          <Stat icon={Zap} label="New clients · plan" value={proj.modelClients} f={(n) => numFmt(n, 1)} sub="per year" color={C.gold} />
        </div>
      </motion.section>

      {/* quick moves */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {moves.map((x) => (
          <button key={x.k} onClick={x.run}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[hsla(197,100%,60%,.35)] bg-[hsla(197,100%,55%,.1)] px-4 text-[13px] font-bold text-white shadow-[0_0_22px_-10px_hsla(197,100%,60%,.9)] transition hover:bg-[hsla(197,100%,55%,.2)] active:scale-[.98]">
            <x.icon className="h-4 w-4 text-[hsl(197,100%,70%)]" />{x.k}
          </button>
        ))}
        <button onClick={resetModel} disabled={!dirty}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 px-4 text-[13px] font-semibold text-white/70 transition hover:text-white disabled:opacity-35">
          <RotateCcw className="h-4 w-4" /> Reset to your numbers
        </button>
      </div>

      {/* tree */}
      <section className={`${glass} mt-4 p-3 sm:p-6`}>
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <Kick color={C.gold}>Growth tree</Kick>
          <span className="text-[11px] text-white/40">Type a number or drag a slider</span>
        </div>
        <GrowthTree calc={calc} />
      </section>

      {/* lifetime value */}
      <LifetimeSection calc={calc} />

      {/* submit plan */}
      <div className="mt-4 flex flex-col items-center gap-2">
        <button onClick={submitPlan}
          className="relative flex min-h-[60px] w-full max-w-md items-center justify-center gap-2.5 overflow-hidden rounded-2xl text-[16px] font-black uppercase tracking-[0.14em] text-white shadow-[0_0_40px_-8px_hsla(188,95%,58%,.85)] transition active:scale-[.99]"
          style={{ background: "linear-gradient(120deg,hsl(217,90%,46%),hsl(200,95%,50%) 55%,hsl(197,100%,48%))" }}>
          <span className="calc-sheen" aria-hidden />
          <Send className="h-5 w-5" /> {plan ? (planStale ? "Update plan" : "Plan submitted") : "Submit plan"}
        </button>
        <p className="text-[11px] text-white/40">Set the leads, close rate and average client you'll work toward, then submit.</p>
      </div>

      {/* target (#6) — optional: only shown once the rep has their number */}
      {target != null && target > 0 && <section className={`${glass} mt-4 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Kick color={C.green}>Your target increase · per year</Kick>
            <CountUp value={target} format={money} className="mt-1 block text-[34px] font-black tabular-nums text-white sm:text-[42px]" />
          </div>
          <MiniInput label="Target increase per year" prefix="$" width="w-36" value={target ?? 0} onChange={(v) => set({ their_number: v })} />
        </div>
        <GlowSlider label="Target increase" value={target ?? 0} min={0} max={targetMax} step={1000} color={C.green} onChange={(v) => set({ their_number: v })} />
        <div className="grid-preserve mt-3 grid grid-cols-2 gap-2.5">
          <div className={`${glassSoft} px-3.5 py-2.5`}>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">New clients that takes</p>
            <CountUp value={target != null && m.ticket > 0 ? Math.ceil(target / m.ticket) : null} format={(n) => numFmt(Math.ceil(n))} className="text-xl font-bold tabular-nums text-white" />
          </div>
          <div className={`${glassSoft} px-3.5 py-2.5`}>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">This plan covers</p>
            <CountUp value={target ? proj.modelRevenue / target : null} format={(n) => pct(n, 0)} className="text-xl font-bold tabular-nums text-white" />
          </div>
        </div>
      </section>}

      {/* summary (#7) */}
      <section className={`${glass} mt-4 p-4 sm:p-5`}>
        <div className="grid-preserve grid grid-cols-2 gap-2 sm:flex sm:items-stretch sm:gap-0">
          {[
            { k: "Today", v: cur, c: "hsl(192,90%,62%)" },
            { k: "Plan adds", v: proj.modelRevenue, c: C.green },
            { k: "New total", v: cur != null ? cur + proj.modelRevenue : null, c: C.gold },
            { k: "Lifetime", v: calc.ltv.plan, c: C.ice },
          ].map((x, i, a) => (
            <div key={x.k} className="flex items-center sm:flex-1">
              <div className="w-full rounded-xl px-3 py-2.5 text-center" style={{ background: `color-mix(in srgb, ${x.c} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${x.c} 35%, transparent)` }}>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: x.c }}>{x.k}</p>
                <CountUp value={x.v} format={moneyShort} className="text-lg font-black tabular-nums text-white sm:text-xl" />
              </div>
              {i < a.length - 1 && <ArrowRight className="mx-1.5 hidden h-4 w-4 shrink-0 text-white/30 sm:block" aria-hidden />}
            </div>
          ))}
        </div>
      </section>

      <AnimatePresence>{plan && <PlanPanel plan={plan} stale={planStale} onClose={() => setPlan(null)} />}</AnimatePresence>

      {/* hidden value panel */}
      <div className="mt-4 flex justify-end">
        <button onClick={() => setShowValue((v) => !v)} aria-expanded={showValue}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold text-white/35 transition hover:text-white/80">
          {showValue ? <X className="h-3.5 w-3.5" /> : <Gem className="h-3.5 w-3.5" />} Value
        </button>
      </div>
      <AnimatePresence>{showValue && <ValuePanel calc={calc} />}</AnimatePresence>

      <p className="mt-6 text-center text-[11px] text-white/35">An illustration from the numbers you shared, per year. Not a guarantee of results.</p>

      {/* live revenue bar — updates while you slide */}
      <ContentBar className="border-t border-[hsla(188,95%,58%,.3)] bg-[hsl(222,46%,5%)] px-3 pt-2.5 shadow-[0_-12px_40px_-12px_hsla(188,95%,58%,.45)] sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[hsl(188,95%,72%)]">This plan brings in</p>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <CountUp value={proj.modelRevenue} format={(n) => `${money(n)}/yr`} className="text-[22px] font-black tabular-nums leading-tight text-white sm:text-[28px]" />
              <Delta now={proj.modelRevenue} before={result.newRevenue} format={money} />
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span className="shrink-0 text-[11px] tabular-nums text-white/55">{numFmt(proj.modelClients, 1)} new clients / yr{multiple != null ? ` · ${multiple >= 9.95 ? Math.round(multiple) : multiple.toFixed(1)}× today's pace` : ""}{lift > 0 ? ` · +${money(lift)} vs today` : ""}</span>
            </div>
            <div className="mt-0.5 text-[11px] text-white/55">
              Lifetime <CountUp value={calc.ltv.plan} format={money} className="font-bold tabular-nums text-[hsl(205,100%,90%)]" /> <span className="text-white/35">· {calc.ltv.years} yrs at {pct(calc.ltv.retention, 0)} kept</span>
            </div>
          </div>
          <button onClick={submitPlan} aria-label="Submit plan"
            className="flex min-h-[52px] shrink-0 items-center gap-1.5 rounded-xl px-4 text-[13px] font-black uppercase tracking-[0.1em] text-white shadow-[0_0_24px_-6px_hsla(188,95%,58%,.9)]"
            style={{ background: "linear-gradient(120deg,hsl(217,90%,46%),hsl(200,95%,50%))" }}>
            <Send className="h-4 w-4" /><span className="hidden sm:inline">{plan && !planStale ? "Submitted" : "Submit"}</span>
          </button>
        </div>
      </ContentBar>
    </div>
  );
}

/** How many times today's pace the plan brings in — replaces the old "% of goal" ring. */
function Multiple({ multiple }: { multiple: number | null }) {
  const txt = multiple == null ? "—" : multiple >= 9.95 ? `${Math.round(multiple)}×` : `${multiple.toFixed(1)}×`;
  return (
    <div className="relative mx-auto grid h-[132px] w-[132px] shrink-0 place-items-center rounded-full border-[9px] border-[hsla(188,95%,58%,.35)] text-center shadow-[0_0_30px_-8px_hsla(188,95%,58%,.8)] md:mx-0"
      role="img" aria-label={`${txt} today's pace`}>
      <div>
        <p className="text-2xl font-black tabular-nums text-white">{txt}</p>
        <p className="mx-auto max-w-[78px] text-[9px] uppercase leading-tight tracking-[0.12em] text-white/45">today's<br />pace</p>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, f, sub, color }: { icon: any; label: string; value: number | null; f: (n: number) => string; sub?: string; color: string }) {
  return (
    <div className="rounded-xl border bg-black/20 px-3.5 py-3" style={{ borderColor: `color-mix(in srgb, ${color} 30%, transparent)` }}>
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color }}><Icon className="h-3.5 w-3.5" />{label}</p>
      <CountUp value={value} format={f} className="mt-1 block truncate text-xl font-black tabular-nums text-white sm:text-2xl" />
      {sub && <p className="truncate text-[11px] text-white/45">{sub}</p>}
    </div>
  );
}

/** Hidden until tapped: what the target is worth next to each package's first year. */
/**
 * Value (Dec 6): our fee and the client's return. The rep picks the package and how they pay; prices fill in
 * from their average client value exactly like Form 2 (and can be edited). Return = what the plan adds over
 * today's pace — our contribution — against what they pay us.
 */
function ValuePanel({ calc }: { calc: Calc }) {
  const { defs } = usePackageDefaults();
  const { result, proj } = calc;
  const [pkg, setPkg] = useState<PackageKey>("command_center");
  const [cadence, setCadence] = useState<"monthly" | "annual">("monthly");
  const [ongoing, setOngoing] = useState<"retainer" | "commission">("retainer");
  const [life, setLife] = useState(false);
  const [edit, setEdit] = useState<{ setup: number | null; monthly: number | null }>({ setup: null, monthly: null });
  const [adjust, setAdjust] = useState(false);
  const [revealed, setRevealed] = useState(false); // the rep taps "Reveal" for the moment of truth // rep-only price editor, closed by default so the client sees clean numbers
  const d = defs[pkg];
  const dflt = useMemo(() => defaultPrices(d, result.avgTicket ?? 0), [d, result.avgTicket]);
  const setup = edit.setup ?? dflt.setup;
  const monthly = edit.monthly ?? dflt.monthly;
  const isCommission = pkg === "growth" && ongoing === "commission";
  const contribution = Math.max(0, proj.modelRevenue - (result.newRevenue ?? 0)); // what we add a year
  const fee = useMemo(() => {
    if (isCommission) return setup + contribution * ((d.commission_rate ?? 25) / 100);
    const p = buildPlan({ pkg: d, setup, monthly, cadence, paymentPlan: false, ongoing: "retainer", signDate: new Date() } as any);
    return p.firstYearTotal ?? setup + monthly * 12;
  }, [isCommission, setup, monthly, cadence, d, contribution]);
  const worth = life ? contribution * calc.ltv.mult : contribution;
  const ratio = fee > 0 && worth > 0 ? worth / fee : null;
  const ratioTxt = ratio == null ? "—" : ratio >= 9.95 ? `${Math.round(ratio)}×` : `${ratio.toFixed(1)}×`;
  const net = worth - fee;
  const payback = contribution > 0 ? Math.ceil(fee / (contribution / 12)) : null;
  // Client-facing: only the first year, never what we'd earn over the years.
  const terms = isCommission
    ? `${money(setup)} setup · then a share of each new client we bring you`
    : cadence === "annual"
      ? `${money(setup)} setup · ${money(monthly)}/mo · first 3 months free`
      : pkg === "growth" ? `${money(setup)} setup · ${money(monthly)}/mo, starting after your 90-day guarantee` : `${money(setup)} setup · ${money(monthly)}/mo`;
  const perDollar = fee > 0 && worth > 0 ? worth / fee : null;
  const pill = (on: boolean) => `min-h-[34px] rounded-lg px-3 text-[12px] font-semibold transition ${on ? "bg-[hsla(197,100%,55%,.2)] text-white" : "text-white/45 hover:text-white"}`;
  return (
    <motion.section initial={{ opacity: 0, y: 12, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, y: 8, height: 0 }} transition={{ duration: 0.45, ease }}
      className={`${glass} mt-2 overflow-hidden`}>
      <div className="flex flex-wrap justify-center gap-1.5 px-4 pt-4" role="tablist" aria-label="Package">
        {PACKAGE_ORDER.map((k) => (
          <button key={k} role="tab" aria-selected={pkg === k} onClick={() => { setPkg(k); setEdit({ setup: null, monthly: null }); }}
            className={`min-h-[40px] rounded-xl border px-4 text-[13px] font-bold transition ${pkg === k ? "border-[hsla(205,100%,88%,.6)] bg-[hsla(205,100%,88%,.14)] text-white" : "border-white/10 text-white/55 hover:text-white"}`}>
            {defs[k].label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-1" role="group" aria-label="How they pay">
        {pkg === "growth" && <>
          <button className={pill(ongoing === "retainer")} aria-pressed={ongoing === "retainer"} onClick={() => setOngoing("retainer")}>Retainer</button>
          <button className={pill(ongoing === "commission")} aria-pressed={ongoing === "commission"} onClick={() => setOngoing("commission")}>Commission</button>
          <span className="mx-1 w-px bg-white/10" />
        </>}
        {!isCommission && <>
          <button className={pill(cadence === "monthly")} aria-pressed={cadence === "monthly"} onClick={() => setCadence("monthly")}>Monthly</button>
          <button className={pill(cadence === "annual")} aria-pressed={cadence === "annual"} onClick={() => setCadence("annual")}>Annual · 3 months free</button>
        </>}
      </div>

      {/* Rep-only: prices fill in from their average client value (same as Form 2); open "Adjust" for a negotiated number */}
      <div className="mt-2 flex justify-center">
        <button onClick={() => setAdjust((a) => !a)} aria-expanded={adjust}
          className="text-[11px] font-semibold text-white/30 underline-offset-2 transition hover:text-white/70 hover:underline">{adjust ? "Done" : "Adjust"}</button>
      </div>
      {adjust && <div className="mx-4 mt-2 grid gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-2">
        <label className="flex items-center justify-between gap-2 text-[12px] text-white/65">Setup
          <MiniInput label="Setup fee" prefix="$" value={setup} onChange={(v) => setEdit((e) => ({ ...e, setup: v }))} />
        </label>
        {!isCommission && (
          <label className="flex items-center justify-between gap-2 text-[12px] text-white/65">Monthly
            <MiniInput label="Monthly fee" prefix="$" value={monthly} onChange={(v) => setEdit((e) => ({ ...e, monthly: v }))} />
          </label>
        )}
        {(edit.setup != null || edit.monthly != null) && (
          <button className="text-left text-[11px] text-white/40 underline underline-offset-2 hover:text-white sm:col-span-2" onClick={() => setEdit({ setup: null, monthly: null })}>Reset to standard price</button>
        )}
      </div>}

      <div className="mt-3 flex justify-center gap-1" role="group" aria-label="Value period">
        {[["Year one", false], ["Lifetime of new clients", true]].map(([l, v]) => (
          <button key={l as string} onClick={() => setLife(v as boolean)} aria-pressed={life === v} className={pill(life === v)}>{l as string}</button>
        ))}
      </div>

      {/* Hero: a reveal — the rep taps it on the call, the return counts up and the $1 bar grows into $X */}
      <div className="px-5 pt-4 text-center sm:px-6">
        {!revealed ? (
          <button onClick={() => setRevealed(true)} disabled={ratio == null}
            className="group relative mx-auto my-3 flex min-h-[120px] w-full max-w-md flex-col items-center justify-center overflow-hidden rounded-2xl border border-[hsla(188,95%,58%,.4)] bg-[hsla(188,95%,58%,.06)] px-6 py-6 transition hover:border-[hsla(188,95%,58%,.8)] disabled:opacity-50">
            <span className="calc-sheen" aria-hidden />
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[hsl(188,95%,72%)]">Every $1 you put in comes back as…</span>
            <span className="mt-2 text-4xl font-black text-white/90 blur-[6px] transition group-hover:blur-[4px]" aria-hidden>$?.??</span>
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[hsl(188,95%,58%)] px-4 py-1.5 text-[12px] font-black uppercase tracking-wider text-[hsl(215,50%,10%)]">
              {ratio == null ? "Move the sliders first" : "Reveal your return"}
            </span>
          </button>
        ) : (
          <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease }}>
            <Kick color={C.green}>Your return</Kick>
            <div className="mx-auto mt-2 flex max-w-md items-end justify-center gap-6">
              <div className="flex flex-col items-center">
                <div className="flex h-36 items-end"><div className="h-6 w-10 rounded-t-md bg-white/25" /></div>
                <p className="mt-1 text-[12px] font-bold text-white/60">$1 in</p>
              </div>
              <div className="flex flex-col items-center">
                <div className="flex h-36 items-end">
                  <motion.div className="w-14 rounded-t-md" initial={{ height: 24 }}
                    animate={{ height: Math.max(28, Math.min(144, 24 * (perDollar ?? 1))) }} transition={{ duration: 1.4, ease }}
                    style={{ background: `linear-gradient(180deg, hsl(188,95%,70%), hsl(211,96%,50%))`, boxShadow: "0 0 28px -4px hsla(188,95%,58%,.8)" }} />
                </div>
                <CountUp value={perDollar} format={(n) => `$${n.toFixed(2)} back`} className="mt-1 block text-[13px] font-black tabular-nums text-[hsl(188,95%,72%)]" />
              </div>
              <div className="pb-6 text-left">
                <CountUp value={ratio} format={(n) => (n >= 9.95 ? `${Math.round(n)}×` : `${n.toFixed(1)}×`)} className="block text-5xl font-black tabular-nums text-white drop-shadow-[0_0_24px_hsla(188,95%,58%,.45)]" />
                <p className="text-[11px] text-white/50">{life ? "on the clients you win in year one" : "in year one"}</p>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {revealed && <BreakEvenChart fee={fee} setup={setup} monthly={monthly} cadence={cadence} isCommission={isCommission}
        commissionPct={d.commission_rate ?? 25} contribution={contribution} growthDelay={pkg === "growth"} />}

      {revealed && <div className="grid gap-2 p-5 sm:grid-cols-3 sm:p-6">
        <div className="rounded-xl border border-[hsla(188,95%,58%,.35)] bg-[hsla(188,95%,58%,.07)] p-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/50">You gain</p>
          <CountUp value={worth} format={money} className="block text-2xl font-black tabular-nums text-white" />
          <p className="text-[10.5px] text-white/45">{life ? `the new clients from year one, over ${calc.ltv.years} years` : "new revenue in year one"}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/50">Your profit</p>
          <p className={`text-2xl font-black tabular-nums ${net >= 0 ? "text-[hsl(188,95%,72%)]" : "text-white/70"}`}>{net >= 0 ? "+" : "−"}{money(Math.abs(net))}</p>
          <p className="text-[10.5px] text-white/45">after your investment</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/50">Pays for itself</p>
          <p className="text-2xl font-black tabular-nums text-white">{payback == null ? "—" : payback <= 12 ? `Month ${Math.max(1, payback)}` : "Year 2"}</p>
          <p className="text-[10.5px] text-white/45">then it's all upside</p>
        </div>
      </div>}

      {/* Their investment — first year only, shown last and calmly */}
      {revealed && <div className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.025] px-4 py-3 sm:mx-6">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">Your investment · first year · {d.label}</p>
          <p className="text-[11px] text-white/45">{terms}</p>
        </div>
        <CountUp value={fee} format={money} className="text-xl font-bold tabular-nums text-white/90" />
      </div>}
      {!revealed && <div className="pb-4" />}
    </motion.section>
  );
}

/** Month by month: what they've invested vs. what they've gained. The lines cross where it's paid back. */
function BreakEvenChart({ fee, setup, monthly, cadence, isCommission, commissionPct, contribution, growthDelay }: {
  fee: number; setup: number; monthly: number; cadence: "monthly" | "annual"; isCommission: boolean; commissionPct: number; contribution: number; growthDelay: boolean;
}) {
  const months = Array.from({ length: 13 }, (_, m) => m);
  const gainAt = (m: number) => (contribution / 12) * m;
  const investAt = (m: number) => {
    if (isCommission) return setup + gainAt(m) * (commissionPct / 100);
    if (cadence === "annual") return fee; // first year paid up front
    const billed = growthDelay ? Math.max(0, m - 3) : m; // Growth: monthly starts after the 90-day guarantee
    return setup + monthly * billed;
  };
  const top = Math.max(gainAt(12), investAt(12), 1) * 1.08;
  const W = 600, H = 190, x = (m: number) => 20 + (m / 12) * (W - 40), y = (v: number) => H - 22 - (v / top) * (H - 40);
  const line = (f: (m: number) => number) => months.map((m) => `${m ? "L" : "M"}${x(m).toFixed(1)},${y(f(m)).toFixed(1)}`).join(" ");
  const cross = months.find((m) => m > 0 && gainAt(m) >= investAt(m));
  return (
    <div className="mx-5 mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:mx-6">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] text-white/55">
        <span className="font-semibold uppercase tracking-[0.14em] text-white/45">Your first 12 months</span>
        <span className="flex gap-3">
          <span className="inline-flex items-center gap-1"><i className="inline-block h-0.5 w-3" style={{ background: C.green }} />What you gain</span>
          <span className="inline-flex items-center gap-1"><i className="inline-block h-0.5 w-3 bg-white/50" />Your investment</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label={cross ? `Paid back in month ${cross}` : "Gain and investment over 12 months"}>
        <defs><linearGradient id="be-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="hsl(188,95%,58%)" stopOpacity=".35" /><stop offset="1" stopColor="hsl(188,95%,58%)" stopOpacity="0" /></linearGradient></defs>
        <motion.path d={`${line(gainAt)} L${x(12)},${y(0)} L${x(0)},${y(0)} Z`} fill="url(#be-g)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, delay: 0.3 }} />
        <path d={line(investAt)} fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="2" strokeDasharray="5 5" />
        <motion.path d={line(gainAt)} fill="none" stroke="hsl(188,95%,62%)" strokeWidth="3" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease: "easeOut" }} style={{ filter: "drop-shadow(0 0 6px hsla(188,95%,58%,.8))" }} />
        {cross != null && (
          <motion.g initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.5, duration: 0.4 }} style={{ transformOrigin: `${x(cross)}px ${y(gainAt(cross))}px` }}>
            <circle cx={x(cross)} cy={y(gainAt(cross))} r="7" fill="hsl(45,100%,60%)" style={{ filter: "drop-shadow(0 0 8px hsl(45,100%,60%))" }} />
            <text x={x(cross)} y={y(gainAt(cross)) - 14} textAnchor="middle" fontSize="13" fontWeight="800" fill="hsl(45,100%,70%)">Paid back · month {cross}</text>
          </motion.g>
        )}
        {[0, 3, 6, 9, 12].map((m) => <text key={m} x={x(m)} y={H - 4} textAnchor="middle" fontSize="11" fill="rgba(255,255,255,.4)">{m === 0 ? "Start" : `M${m}`}</text>)}
      </svg>
    </div>
  );
}

interface PlanSnap { ltv: number; ltvToday: number; ltvYears: number; ltvRetention: number; leads: number; closeRate: number; ticket: number; current: number; clients: number; revenue: number; todayRevenue: number; before: { leads: number; closeRate: number; ticket: number; clients: number } }

/** Opens at the bottom after "Submit plan": the levers they chose and a 12-month build-up vs. today's pace. */
function PlanPanel({ plan, stale, onClose }: { plan: PlanSnap; stale: boolean; onClose: () => void }) {
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const monthly = plan.revenue / 12, todayMonthly = plan.todayRevenue / 12;
  const top = Math.max(plan.revenue, plan.todayRevenue, 1) * 1.08;
  const added = plan.revenue - plan.todayRevenue;
  const pillars = [
    { k: "Leads", v: `${numFmt(plan.leads)} / yr`, s: `${numFmt(plan.leads / 12, 1)} a month`, c: C.green, d: <Delta now={plan.leads} before={plan.before.leads} format={(n) => numFmt(n)} /> },
    { k: "Close rate", v: pct(plan.closeRate), s: plan.closeRate > 0 ? `1 in ${numFmt(1 / plan.closeRate, 1)} leads` : "", c: C.blue, d: <Delta now={plan.closeRate * 100} before={plan.before.closeRate * 100} format={(n) => `${numFmt(n, 1)} pts`} /> },
    { k: "Average client", v: money(plan.ticket), s: "per year", c: C.sky, d: <Delta now={plan.ticket} before={plan.before.ticket} format={money} /> },
    { k: "New clients", v: `${numFmt(plan.clients, 1)} / yr`, s: `${numFmt(plan.clients / 12, 1)} a month`, c: C.gold, d: <Delta now={plan.clients} before={plan.before.clients} format={(n) => numFmt(n, 1)} /> },
  ];
  return (
    <motion.section id="calc-plan" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.55, ease }}
      className={`${glass} relative mt-4 scroll-mt-4 overflow-hidden p-5 sm:p-7`}>
      <span className="calc-sheen" aria-hidden />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <Kick color={C.green}>Your plan</Kick>
          <h2 className="mt-1 flex items-center gap-2 text-xl font-black text-white sm:text-2xl">
            <CheckCircle2 className="h-6 w-6 text-[hsl(188,95%,72%)]" />
            {`${money(plan.revenue)} new revenue in year one`}
          </h2>
          {added > 0 && <p className="mt-0.5 text-[13px] text-white/60">+{money(added)} more than today's pace</p>}
          {stale && <p className="mt-1 text-[12px] text-[hsl(205,100%,90%)]">Numbers changed — tap Update plan to refresh.</p>}
        </div>
        <button onClick={onClose} aria-label="Close plan" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white/45 hover:text-white"><X className="h-4 w-4" /></button>
      </div>

      <div className="grid-preserve relative mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {pillars.map((x) => (
          <div key={x.k} className="rounded-xl border bg-black/25 px-3.5 py-3" style={{ borderColor: `color-mix(in srgb, ${x.c} 35%, transparent)` }}>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: x.c }}>{x.k}</p>
            <p className="mt-0.5 truncate text-lg font-black tabular-nums text-white sm:text-xl">{x.v}</p>
            <p className="truncate text-[11px] text-white/45">{x.s}</p>
            {x.d && <div className="mt-1">{x.d}</div>}
          </div>
        ))}
      </div>

      {/* 12-month build-up */}
      <div className="relative mt-5 rounded-xl border border-white/[0.07] bg-black/25 p-3 sm:p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold uppercase tracking-[0.14em] text-white/55">New revenue added · month by month</span>
          <span className="flex items-center gap-3 text-white/50">
            <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm" style={{ background: C.green }} />Plan</span>
            <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm bg-white/25" />Today's pace</span>
          </span>
        </div>
        <div className="relative h-48 sm:h-56" role="img" aria-label={`Plan adds ${money(plan.revenue)} over 12 months vs ${money(plan.todayRevenue)} at today's pace`}>
          <div className="absolute inset-0 flex items-end gap-1 sm:gap-1.5">
            {months.map((mo) => {
              const v = monthly * mo, t = todayMonthly * mo, done = mo === 12;
              return (
                <div key={mo} className="relative flex h-full flex-1 items-end justify-center">
                  <div className="absolute bottom-0 w-full rounded-t-sm bg-white/[0.12]" style={{ height: `${(t / top) * 100}%` }} />
                  <motion.div className="relative w-[70%] rounded-t-md" initial={{ height: 0 }} animate={{ height: `${(v / top) * 100}%` }}
                    transition={{ delay: 0.1 + mo * 0.05, duration: 0.6, ease }}
                    style={{ background: done ? `linear-gradient(180deg, ${C.green}, hsl(222,85%,36%))` : `linear-gradient(180deg, ${C.sky}, hsl(217,90%,40%))`, boxShadow: done ? `0 0 14px -2px ${C.green}` : `0 0 12px -4px ${C.sky}` }} />
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-1.5 flex gap-1 sm:gap-1.5">
          {months.map((mo) => <span key={mo} className="flex-1 text-center text-[9.5px] tabular-nums text-white/40 sm:text-[10.5px]">{mo}</span>)}
        </div>
      </div>

      <div className="grid-preserve relative mt-4 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        {[
          { k: "Added in year one", v: money(plan.revenue), c: C.green },
          { k: "Today's pace", v: money(plan.todayRevenue), c: "rgba(255,255,255,.6)" },
          { k: "New total", v: money(plan.current + plan.revenue), c: C.gold },
          { k: `Lifetime · ${plan.ltvYears} yrs`, v: money(plan.ltv), c: C.ice },
        ].map((x) => (
          <div key={x.k} className="rounded-xl bg-white/[0.04] px-2 py-2.5">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] sm:text-[10px]" style={{ color: x.c }}>{x.k}</p>
            <p className="truncate text-[15px] font-black tabular-nums text-white sm:text-lg">{x.v}</p>
          </div>
        ))}
      </div>
    </motion.section>
  );
}

/** Lifetime value of the new clients — retention and years are sliders; saved to the client. */
function LifetimeSection({ calc }: { calc: Calc }) {
  const { ltv, set, model: m } = calc;
  return (
    <section className={`${glass} relative mt-4 overflow-hidden p-5 sm:p-6`}>
      <span className="calc-sheen" aria-hidden />
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Kick color={C.ice}>Lifetime value · new clients from one year</Kick>
          <CountUp value={ltv.plan} format={money} className="mt-1 block text-[34px] font-black tabular-nums leading-tight sm:text-[44px]"
            style={{ backgroundImage: "linear-gradient(120deg, hsl(205,100%,96%), hsl(197,100%,66%))", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }} />
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Delta now={ltv.plan} before={ltv.today} format={money} />
            <span className="text-[12px] text-white/50">{numFmt(calc.proj.modelClients, 1)} clients × {money(ltv.perClient)} each</span>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[hsla(205,100%,88%,.3)] bg-[hsla(205,100%,88%,.06)] px-3 py-2">
          <InfinityIcon className="h-5 w-5 text-[hsl(205,100%,90%)]" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/50">One client is worth</p>
            <CountUp value={ltv.perClient} format={money} className="text-lg font-black tabular-nums text-white" />
            <p className="text-[10.5px] text-white/45">{money(m.ticket)}/yr × {numFmt(ltv.mult, 1)} yrs</p>
          </div>
        </div>
      </div>
      <div className="relative mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-white/70">Clients kept each year</span>
            <MiniInput label="Clients kept each year, percent" width="w-20" value={Math.round(ltv.retention * 100)} onChange={(v) => set({ ltv_retention: Math.min(1, Math.max(0, v / 100)) })} />
          </div>
          <GlowSlider label="Clients kept each year" value={Math.round(ltv.retention * 100)} min={50} max={100} step={1} color={C.ice}
            onChange={(v) => set({ ltv_retention: v / 100 })} />
          <p className="text-right text-[10.5px] tabular-nums text-white/45">{pct(ltv.retention, 0)} stay · {pct(1 - ltv.retention, 0)} leave each year</p>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-white/70">Years counted</span>
            <MiniInput label="Years counted" width="w-20" value={ltv.years} onChange={(v) => set({ ltv_years: Math.min(40, Math.max(1, Math.round(v))) })} />
          </div>
          <GlowSlider label="Years counted" value={ltv.years} min={1} max={20} step={1} color={C.sky}
            onChange={(v) => set({ ltv_years: v })} />
          <p className="text-right text-[10.5px] tabular-nums text-white/45">{ltv.years} {ltv.years === 1 ? "year" : "years"}</p>
        </div>
      </div>
    </section>
  );
}
