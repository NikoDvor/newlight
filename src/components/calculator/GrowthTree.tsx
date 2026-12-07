import { motion } from "framer-motion";
import { type ReactNode } from "react";
import type { useDiscoveryNumbers } from "@/hooks/useDiscoveryNumbers";
import { C, CountUp, Delta, GlowSlider, MiniInput, money, numFmt, pct } from "./kit";

type Calc = ReturnType<typeof useDiscoveryNumbers>;
const ease = [0.22, 1, 0.36, 1] as any;

/**
 * Growth Tree (no goal): Where you are → today's pace vs. what the plan delivers →
 * the three levers (leads, close rate, average client) → what the plan adds and the new total.
 * Every lever is a box + slider; the goal is never used here.
 */
export default function GrowthTree({ calc }: { calc: Calc }) {
  const { result, model: m, setM, set, proj } = calc;
  const b = calc.base;
  const roundUp = (n: number, step: number) => Math.ceil(n / step) * step;
  const ticketMax = roundUp(Math.max(100000, (b.ticket || 0) * 10, m.ticket * 1.25), 5000);
  const leadsMax = roundUp(Math.max(1000, (b.leads || 0) * 10, m.leads * 1.25), 50);
  const today = result.newRevenue ?? 0;
  const lift = proj.modelRevenue - today;
  const liftPct = today > 0 ? lift / today : null;
  const cur = result.currentRevenue;

  return (
    <div className="relative">
      <div className="calc-grid pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative">
        {/* Row 0 — where they are */}
        <div className="flex justify-center">
          <Node i={0} color="hsl(192,90%,62%)" label="Where you are" value={cur} format={money} sub={`per year · ${numFmt(result.currentClients)} clients`} className="w-full max-w-[340px]">
            <Edit label="Current revenue per year" value={cur ?? 0} prefix="$" onChange={(v) => set({ current_revenue: v, current_revenue_period: "year" })} />
          </Node>
        </div>
        <Branch from={[50]} to={[25, 75]} colors={["rgba(255,255,255,.5)", C.green]} />
        <VLine color={C.green} />

        {/* Row 1 — today's pace vs. the plan */}
        <div className="flex flex-col md:grid md:grid-cols-2 md:gap-4">
          <Node i={1} color="rgba(255,255,255,.6)" label="Today's pace adds" value={result.newRevenue} format={money}
            sub={`${numFmt(result.newClients, 1)} new clients / yr`} />
          <VLine color={C.green} />
          <Node i={2} color={C.green} label="With NewLight" value={proj.modelRevenue} format={money} sub={`${numFmt(proj.modelClients, 1)} new clients / yr`} glow
            delta={<Delta now={proj.modelRevenue} before={today} format={money} />} />
        </div>
        <Branch from={[75]} to={[17, 50, 83]} colors={[C.green, C.blue, C.sky]} />
        <VLine color={C.blue} />

        {/* Row 2 — the three levers */}
        <div className="flex flex-col md:grid md:grid-cols-3 md:gap-4">
          <Node i={3} color={C.green} label="Leads per year" value={m.leads} format={(n) => numFmt(n)} sub={`${numFmt(m.leads / 12, 1)} a month`}>
            <Lever label="Leads per year" display={numFmt(m.leads)} value={m.leads} min={0} max={leadsMax} step={1} color={C.green}
              before={b.leads} now={m.leads} fmt={(n) => numFmt(n)}
              onChange={(v) => setM({ leads: v })} input={<MiniInput label="Leads per year" value={m.leads} width="w-20" onChange={(v) => setM({ leads: v })} />} />
          </Node>
          <VLine color={C.blue} />
          <Node i={4} color={C.blue} label="Close rate" value={m.closeRate} format={(n) => pct(n)} sub={m.closeRate > 0 ? `1 in ${numFmt(1 / m.closeRate, 1)} leads` : ""}>
            <Lever label="Close rate" display={`${pct(m.closeRate)}`}
              value={Math.round(m.closeRate * 1000) / 10} min={0} max={100} step={0.5} color={C.blue}
              before={b.closeRate * 100} now={m.closeRate * 100} fmt={(n) => `${numFmt(n, 1)} pts`}
              onChange={(v) => setM({ closeRate: v / 100 })}
              input={<MiniInput label="Close rate percent" value={Math.round(m.closeRate * 1000) / 10} width="w-20" onChange={(v) => setM({ closeRate: Math.min(1, Math.max(0, v / 100)) })} />} />
          </Node>
          <VLine color={C.sky} />
          <Node i={5} color={C.sky} label="Average client" value={m.ticket} format={money} sub="per year">
            <Lever label="Avg client value" display={money(m.ticket)} value={m.ticket} min={0} max={ticketMax} step={250} color={C.sky}
              before={b.ticket} now={m.ticket} fmt={money}
              onChange={(v) => setM({ ticket: v })} input={<MiniInput label="Average client value" prefix="$" value={m.ticket} onChange={(v) => setM({ ticket: v })} />} />
          </Node>
        </div>
        <Branch from={[17, 83]} to={[25, 75]} colors={[C.green, C.gold]} />
        <VLine color={C.gold} />

        {/* Row 3 — what it adds up to */}
        <div className="flex flex-col md:grid md:grid-cols-2 md:gap-4">
          <Node i={6} color={C.green} label="Our contribution" value={lift} format={(n) => `${n >= 0 ? "+" : "−"}${money(Math.abs(n))}`}
            sub={liftPct != null ? `${liftPct >= 0 ? "+" : "−"}${pct(Math.abs(liftPct), 0)} more new revenue a year` : "per year"} />
          <VLine color={C.gold} />
          <Node i={7} color={C.gold} label="New total revenue" value={cur != null ? cur + proj.modelRevenue : null} format={money}
            sub={cur ? `${pct(proj.modelRevenue / cur, 0)} growth in a year` : "per year"} />
        </div>
      </div>
    </div>
  );
}

function Node({ label, value, format, sub, color, children, glow, className = "", i, delta }: {
  label: string; value: number | null; format: (n: number) => string; sub?: string; color: string; children?: ReactNode; glow?: boolean; className?: string; i: number; delta?: ReactNode;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.1 + i * 0.07, duration: 0.5, ease }}
      className={`relative min-w-0 overflow-hidden rounded-2xl border bg-[hsla(222,44%,7%,.88)] p-3 sm:p-4 ${className}`}
      style={{ borderColor: `color-mix(in srgb, ${color} 45%, transparent)`, boxShadow: `0 0 0 1px color-mix(in srgb, ${color} 10%, transparent), 0 18px 40px -26px ${color}${glow ? `, 0 0 46px -14px ${color}` : ""}` }}>
      <div className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} aria-hidden />
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] sm:text-[11px]" style={{ color }}>{label}</p>
      <CountUp value={value} format={format} className="mt-1 block truncate text-[22px] font-black tabular-nums leading-tight text-white sm:text-[30px]" />
      {sub && <p className="truncate text-[11px] text-white/50 sm:text-[12px]">{sub}</p>}
      {delta && <div className="mt-1.5">{delta}</div>}
      {children}
    </motion.div>
  );
}

function Edit({ label, value, onChange, prefix }: { label: string; value: number; onChange: (v: number) => void; prefix?: string }) {
  return (
    <div className="mt-2 flex items-center justify-between gap-2">
      <span className="text-[10.5px] text-white/40">Edit</span>
      <MiniInput label={label} prefix={prefix} value={value} width="w-28" onChange={onChange} />
    </div>
  );
}

function Lever({ label, display, value, min, max, step, onChange, input, color, before, now, fmt }: {
  label: string; display: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; input: ReactNode; color: string;
  before?: number; now?: number; fmt?: (n: number) => string;
}) {
  return (
    <div className="mt-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-[11px] font-medium text-white/65">{label}</span>
        {input}
      </div>
      <GlowSlider label={label} value={value} min={min} max={max} step={step} color={color} onChange={onChange}
        base={before ?? null} />
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {before != null && now != null && fmt ? <Delta now={now} before={before} format={fmt} unit="with NewLight" /> : <span />}
        <p className="text-right text-[10.5px] tabular-nums text-white/45">{display}</p>
      </div>
    </div>
  );
}

/** Glowing animated connectors between tree rows (x positions in % of the width). */
function Branch({ from, to, colors }: { from: number[]; to: number[]; colors: string[] }) {
  const paths: { d: string; c: string }[] = [];
  if (from.length === 1) to.forEach((x, k) => paths.push({ d: `M ${from[0]} 0 C ${from[0]} 22, ${x} 18, ${x} 40`, c: colors[k] || C.sky }));
  else from.forEach((x, k) => paths.push({ d: `M ${x} 0 L ${to[k]} 40`, c: colors[k] || C.sky }));
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="hidden h-11 w-full md:block" aria-hidden>
      {paths.map((p, k) => (
        <g key={k}>
          <path d={p.d} fill="none" stroke={p.c} strokeOpacity={0.18} strokeWidth={3} vectorEffect="non-scaling-stroke" />
          <path d={p.d} fill="none" stroke={p.c} strokeWidth={2} vectorEffect="non-scaling-stroke" className="calc-flow" style={{ filter: `drop-shadow(0 0 4px ${p.c})` }} />
        </g>
      ))}
    </svg>
  );
}

/** Phone: a short glowing vertical link between stacked cards. */
function VLine({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 10 30" className="mx-auto block h-7 w-3 md:hidden" aria-hidden>
      <path d="M 5 0 L 5 30" stroke={color} strokeOpacity={0.2} strokeWidth={3} />
      <path d="M 5 0 L 5 30" stroke={color} strokeWidth={2} className="calc-flow" style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
    </svg>
  );
}
