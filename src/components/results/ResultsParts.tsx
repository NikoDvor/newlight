import { useState, type ReactNode } from "react";
import { ChevronDown, Info } from "lucide-react";

export const card = { background: "hsla(215,35%,10%,.8)", border: "1px solid hsla(211,96%,60%,.12)" } as const;
const NEON = "hsl(211,96%,60%)";

/** Collapsible "how this page works" box. Open the first time, then remembers per page. */
export function HowItWorks({ id, title = "How this page works", children }: { id: string; title?: string; children: ReactNode }) {
  const key = `nl_hiw_${id}`;
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(key) !== "closed"; } catch { return true; } });
  const toggle = () => { const n = !open; setOpen(n); try { localStorage.setItem(key, n ? "open" : "closed"); } catch { /* optional */ } };
  return (
    <div className="rounded-xl" style={{ background: "hsla(211,96%,60%,.06)", border: "1px solid hsla(211,96%,60%,.18)" }}>
      <button type="button" onClick={toggle} className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-white/80"><Info className="h-3.5 w-3.5" style={{ color: NEON }} />{title}</span>
        <ChevronDown className={`h-4 w-4 text-white/40 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="px-4 pb-3 text-xs leading-relaxed text-white/60 space-y-1.5">{children}</div>}
    </div>
  );
}

export function Panel({ title, hint, children, right }: { title: string; hint?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-2xl p-4 sm:p-5 space-y-3" style={card}>
      <div className="flex items-start justify-between gap-3">
        <div><h3 className="text-sm font-semibold text-white">{title}</h3>{hint && <p className="text-[11px] text-white/45 mt-0.5">{hint}</p>}</div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl p-3.5" style={card}>
      <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold">{label}</p>
      <p className="text-2xl font-bold text-white mt-1">{value}</p>
      {sub && <p className="text-[11px] text-white/45 mt-0.5">{sub}</p>}
    </div>
  );
}

/** Horizontal funnel: bar width is share of the first step, with the step-to-step conversion between rows. */
export function FunnelBars({ steps }: { steps: { label: string; value: number; note?: string }[] }) {
  const top = Math.max(1, steps[0]?.value || 1);
  return (
    <div className="space-y-1">
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1].value : 0;
        const conv = i && prev ? Math.round((s.value / prev) * 100) : null;
        return (
          <div key={s.label}>
            {conv !== null && <p className="text-[10px] text-white/35 pl-1 py-0.5">↓ {conv}% move on</p>}
            <div className="flex items-center gap-3">
              <div className="w-28 sm:w-36 shrink-0 text-xs text-white/70">{s.label}{s.note && <span className="block text-[10px] text-white/35">{s.note}</span>}</div>
              <div className="flex-1 h-8 rounded-lg bg-white/[0.04] overflow-hidden">
                <div className="h-full rounded-lg flex items-center px-2.5 text-xs font-bold text-white" style={{ width: `${Math.max(s.value ? 6 : 0, (s.value / top) * 100)}%`, background: `linear-gradient(90deg, hsla(211,96%,56%,${1 - i * 0.12}), hsla(197,92%,60%,${0.9 - i * 0.12}))`, transition: "width .4s" }}>{s.value}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Chip({ active, onClick, children, count }: { active: boolean; onClick: () => void; children: ReactNode; count?: number }) {
  return (
    <button type="button" onClick={onClick} className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${active ? "bg-[hsla(211,96%,60%,.22)] border-[hsla(211,96%,60%,.5)] text-white" : "bg-white/[0.03] border-white/10 text-white/60 hover:text-white"}`}>
      {children}{count !== undefined && <span className="ml-1.5 text-white/40">{count}</span>}
    </button>
  );
}

export function Empty({ text }: { text: string }) {
  return <p className="text-xs text-white/40 py-6 text-center">{text}</p>;
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead><tr className="text-left text-white/40">{head.map((h, i) => <th key={h} className={`py-1.5 pr-3 font-semibold ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-white/5 text-white/80">{r.map((c, j) => <td key={j} className={`py-2 pr-3 ${j ? "text-right tabular-nums" : "font-medium text-white"}`}>{c}</td>)}</tr>
          ))}
          {!rows.length && <tr><td colSpan={head.length} className="py-5 text-center text-white/35">Nothing in this period.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
