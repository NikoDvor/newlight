// Texting setup steps under Form 4 → Dialer → Texting (Dec 23 2026, Niko). Rules: src/lib/firmTexting.ts (tested).
import { textingSteps, textingFirmReady, BD_TYPES, type TextingSetup } from "@/lib/firmTexting";
import { CheckCircle2, Circle } from "lucide-react";

const inp = "w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[12px] text-white placeholder:text-white/35";
const WHO = { firm: "You", newlight: "NewLight", carriers: "Carriers" } as const;

export function TextingSetupPanel({ value, onChange, firmType }: { value: TextingSetup; onChange: (v: TextingSetup) => void; firmType: string }) {
  const steps = textingSteps(firmType, value);
  const up = (p: Partial<TextingSetup>) => onChange({ ...value, ...p });
  const ready = textingFirmReady(firmType, value);
  const st = value.status || "not_started";
  return (
    <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <p className="text-xs font-semibold text-white">What turning on texting takes</p>
      <ol className="mt-2 space-y-1.5">
        {steps.map((s, i) => (
          <li key={s.key} className="flex gap-2 text-[12px]">
            {s.done ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> : <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/30" />}
            <span><span className="text-white/90">{i + 1}. {s.title}</span> <span className="text-[10px] uppercase tracking-wide text-white/35">· {WHO[s.who]}</span><span className="block text-white/50">{s.detail}</span></span>
          </li>
        ))}
      </ol>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input className={inp} placeholder="Legal business name" value={value.legal_name || ""} onChange={(e) => up({ legal_name: e.target.value })} />
        <select className={inp} value={value.volume || "low"} onChange={(e) => up({ volume: e.target.value as any })}><option value="low">Low volume (1–5 people texting)</option><option value="standard">Standard (more than ~2,000 texts a day)</option></select>
        <input className={inp} placeholder="Website (https://…)" value={value.website || ""} onChange={(e) => up({ website: e.target.value })} />
        <input className={inp} placeholder="Privacy policy link (https://…)" value={value.privacy_url || ""} onChange={(e) => up({ privacy_url: e.target.value })} />
        <input className={inp} placeholder="Terms link (https://…)" value={value.terms_url || ""} onChange={(e) => up({ terms_url: e.target.value })} />
        <input className={inp} placeholder={BD_TYPES.has(firmType) ? "Archive (Smarsh, Global Relay…)" : "Archive (or: NewLight's message log)"} value={value.archive || ""} onChange={(e) => up({ archive: e.target.value })} />
        <textarea className={`${inp} sm:col-span-2`} rows={2} placeholder="How people agree to texts (where, what they check or say)" value={value.opt_in || ""} onChange={(e) => up({ opt_in: e.target.value })} />
        <textarea className={`${inp} sm:col-span-2`} rows={3} placeholder="Sample messages, one per line, each with your firm's name and 'Reply STOP to opt out'" value={value.samples || ""} onChange={(e) => up({ samples: e.target.value })} />
        {BD_TYPES.has(firmType) && <label className="flex items-center gap-2 text-[12px] text-white/80 sm:col-span-2"><input type="checkbox" checked={!!value.cco_ok} onChange={(e) => up({ cco_ok: e.target.checked })} /> Our CCO approved texting for this firm</label>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {st === "not_started" || st === "rejected" ? (
          <button type="button" disabled={!ready} onClick={() => up({ status: "requested", requested_at: new Date().toISOString() })} className="rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Ask NewLight to register texting</button>
        ) : <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">Status: {st}</span>}
        {!ready && <span className="text-[11px] text-white/45">Finish your steps above first.</span>}
      </div>
      <p className="mt-2 text-[11px] text-white/40">Until it's approved, the texting toggle stays on as a request only; no texts go out.</p>
    </div>
  );
}
