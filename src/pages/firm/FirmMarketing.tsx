import { useFirm } from "./FirmLayout";
import { PageHeader, card } from "./firmUi";
import { OUTREACH_MODULES } from "@/lib/outreachModules";

// Display only for now: the channels NewLight runs for this firm, by step.
export default function FirmMarketing() {
  const { steps } = useFirm();
  const groups = ([["Step One", 1, "Get Found"], ["Step Two", 2, "Fill the Calendar"]] as const).filter(([, n]) => steps.includes(n));
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Growth channels" sub="The marketing NewLight runs for you." />
      {groups.map(([step, , label]) => (
        <div key={step} className="mb-6">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">{step} · {label}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {OUTREACH_MODULES.filter((m) => m.step === step).map((m) => (
              <div key={m.slug} className={`${card} relative overflow-hidden p-4`}>
                <div className="absolute -right-8 -top-8 h-20 w-20 rounded-full blur-2xl" style={{ background: `hsla(${m.hue},90%,62%,.22)` }} />
                <m.icon className="h-5 w-5" style={{ color: `hsl(${m.hue},90%,70%)` }} />
                <p className="mt-3 text-sm font-bold text-white">{m.title}</p>
                <p className="text-[11px] text-white/50 mt-1 leading-5">{m.tagline}</p>
                <div className="mt-3 grid grid-cols-3 gap-1">
                  {m.kpis.map((k) => <div key={k}><p className="text-[9px] uppercase text-white/35 leading-3">{k}</p><p className="text-sm font-bold text-white">—</p></div>)}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
