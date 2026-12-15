import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Eye, PenLine } from "lucide-react";
import { Input } from "@/components/ui/input";
import { profileFields, missingBlanks, profileDone, type Playbook } from "@/lib/firmPlaybook";

const inputCls = "bg-white/[0.06] border-white/10 text-white placeholder:text-white/30";
const SECTIONS = [{ k: "profile", l: "1 · Your company" }, { k: "objections", l: "2 · Objection handling" }, { k: "steps", l: "3 · Call script" }, { k: "messages", l: "4 · Follow-up messages" }] as const;
const CHANNELS = [{ k: "email", l: "Email" }, { k: "text", l: "Text" }, { k: "voicemail", l: "Voicemail" }, { k: "linkedin", l: "LinkedIn" }] as const;

/** Shows text with [Blanks]: amber when still empty, filled in when preview is on. */
export function Blanks({ text, values, preview }: { text: string; values: Record<string, string>; preview?: boolean }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(/\[([^\]]+)\]/g)) {
    parts.push(text.slice(last, m.index));
    const v = (values[m[1]] || "").trim();
    parts.push(preview && v ? <span key={m.index} className="text-emerald-200">{v}</span>
      : <span key={m.index} className={`rounded px-1 ${v ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/20 text-amber-200"}`}>{m[0]}</span>);
    last = (m.index || 0) + m[0].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

export function PlaybookEditor({ value, onChange, firmType, compact }: { value: Playbook; onChange: (p: Playbook) => void; firmType: string | null; compact?: boolean }) {
  const [sec, setSec] = useState<(typeof SECTIONS)[number]["k"]>("profile");
  const [preview, setPreview] = useState(false);
  const fields = profileFields(firmType as any);
  const miss = missingBlanks(value);
  const done = profileDone(value, firmType as any);
  const setObj = (i: number, patch: Partial<Playbook["objections"][number]>) => onChange({ ...value, objections: value.objections.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
  const setStep = (i: number, patch: Partial<Playbook["steps"][number]>) => onChange({ ...value, steps: value.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const setMsg = (i: number, patch: Partial<Playbook["messages"][number]>) => onChange({ ...value, messages: value.messages.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const move = <T,>(list: T[], i: number, d: number) => { const n = [...list]; const j = i + d; if (j < 0 || j >= n.length) return n; [n[i], n[j]] = [n[j], n[i]]; return n; };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {SECTIONS.map((s) => <button key={s.k} onClick={() => setSec(s.k)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${sec === s.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/55 hover:text-white"}`}>{s.l}</button>)}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-[11px] text-white/50">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-emerald-400" style={{ width: `${done}%` }} /></div>{done}% filled in
          </div>
          {sec !== "profile" && <button onClick={() => setPreview((p) => !p)} className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/70">{preview ? <><PenLine className="h-3 w-3" /> Edit</> : <><Eye className="h-3 w-3" /> Preview filled in</>}</button>}
        </div>
      </div>
      {miss.length > 0 && <p className="mb-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-[11px] text-amber-100/85">Blanks still empty: {miss.map((m) => `[${m}]`).join(", ")}. Fill them in under "Your company" and every script updates.</p>}

      {sec === "profile" && (
        <div className={`grid gap-3 ${compact ? "" : "sm:grid-cols-2"}`}>
          {fields.map((f) => (
            <label key={f.k} className={`block ${f.long && !compact ? "sm:col-span-2" : ""}`}>
              <span className="text-xs font-semibold text-white/75">{f.label} <span className="font-normal text-white/30">[{f.k}]</span></span>
              {f.long ? <textarea rows={2} placeholder={f.hint} value={value.profile[f.k] || ""} onChange={(e) => onChange({ ...value, profile: { ...value.profile, [f.k]: e.target.value } })} className={`mt-1 w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} />
                : <Input placeholder={f.hint} value={value.profile[f.k] || ""} onChange={(e) => onChange({ ...value, profile: { ...value.profile, [f.k]: e.target.value } })} className={`mt-1 ${inputCls}`} />}
            </label>
          ))}
        </div>
      )}

      {sec === "objections" && (
        <div className="space-y-3">
          <p className="text-[11px] text-white/45">What prospects say, your answer, and the question that keeps the call going. Use [Blanks] like [Firm name]; they fill in from "Your company". Your salesmen see the answer the moment they tap the objection in the dialer.</p>
          {value.objections.map((o, i) => (
            <div key={i} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-white/35">{i + 1}</span>
                <Input value={o.objection} placeholder="What they say" onChange={(e) => setObj(i, { objection: e.target.value })} className={`font-semibold ${inputCls}`} />
                <button onClick={() => onChange({ ...value, objections: move(value.objections, i, -1) })} className="text-white/35 hover:text-white"><ArrowUp className="h-4 w-4" /></button>
                <button onClick={() => onChange({ ...value, objections: move(value.objections, i, 1) })} className="text-white/35 hover:text-white"><ArrowDown className="h-4 w-4" /></button>
                <button onClick={() => onChange({ ...value, objections: value.objections.filter((_, j) => j !== i) })} className="text-white/35 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
              </div>
              {preview ? (
                <div className="mt-2 space-y-1 pl-5 text-[13px] leading-5">
                  <p className="text-white/80"><Blanks text={o.response} values={value.profile} preview /></p>
                  {o.followup && <p className="text-sky-200/80">→ <Blanks text={o.followup} values={value.profile} preview /></p>}
                </div>
              ) : (
                <div className="mt-2 grid gap-2 pl-5">
                  <textarea rows={2} value={o.response} placeholder="Your answer" onChange={(e) => setObj(i, { response: e.target.value })} className={`w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} />
                  <Input value={o.followup} placeholder="Question to ask next" onChange={(e) => setObj(i, { followup: e.target.value })} className={inputCls} />
                </div>
              )}
            </div>
          ))}
          <button onClick={() => onChange({ ...value, objections: [...value.objections, { objection: "", response: "", followup: "" }] })} className="flex items-center gap-1 rounded-md border border-white/15 px-3 py-1.5 text-xs text-white/70"><Plus className="h-3.5 w-3.5" /> Add objection</button>
        </div>
      )}

      {sec === "steps" && (
        <div className="space-y-3">
          <p className="text-[11px] text-white/45">The call in order. [Prospect name] and [Your name] fill in on each call; [day] and [time] are said live.</p>
          {value.steps.map((s, i) => (
            <div key={i} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center gap-2">
                <Input value={s.label} onChange={(e) => setStep(i, { label: e.target.value })} className={`max-w-xs text-xs font-semibold ${inputCls}`} />
                <div className="flex-1" />
                <button onClick={() => onChange({ ...value, steps: move(value.steps, i, -1) })} className="text-white/35 hover:text-white"><ArrowUp className="h-4 w-4" /></button>
                <button onClick={() => onChange({ ...value, steps: move(value.steps, i, 1) })} className="text-white/35 hover:text-white"><ArrowDown className="h-4 w-4" /></button>
                <button onClick={() => onChange({ ...value, steps: value.steps.filter((_, j) => j !== i) })} className="text-white/35 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
              </div>
              {preview ? <p className="mt-2 text-[13px] leading-5 text-white/80"><Blanks text={s.text} values={value.profile} preview /></p>
                : <textarea rows={2} value={s.text} onChange={(e) => setStep(i, { text: e.target.value })} className={`mt-2 w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} />}
            </div>
          ))}
          <button onClick={() => onChange({ ...value, steps: [...value.steps, { k: `custom-${Date.now()}`, label: "New step", text: "" }] })} className="flex items-center gap-1 rounded-md border border-white/15 px-3 py-1.5 text-xs text-white/70"><Plus className="h-3.5 w-3.5" /> Add step</button>
        </div>
      )}
      {sec === "messages" && (
        <div className="space-y-3">
          <p className="text-[11px] text-white/45">Messages your salesmen copy and send themselves after calls and meetings. Texts only go to people who agreed to texts and must include "Reply STOP to opt out". Have compliance approve the wording.</p>
          {value.messages.map((m, i) => (
            <div key={i} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input value={m.label} onChange={(e) => setMsg(i, { label: e.target.value })} className={`max-w-[220px] text-xs font-semibold ${inputCls}`} />
                <select value={m.channel} onChange={(e) => setMsg(i, { channel: e.target.value as any })} className="rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white">
                  {CHANNELS.map((c) => <option key={c.k} value={c.k} className="bg-[hsl(220,35%,12%)]">{c.l}</option>)}
                </select>
                <Input value={m.when} placeholder="When to send" onChange={(e) => setMsg(i, { when: e.target.value })} className={`min-w-[180px] flex-1 text-xs ${inputCls}`} />
                <button onClick={() => onChange({ ...value, messages: move(value.messages, i, -1) })} className="text-white/35 hover:text-white"><ArrowUp className="h-4 w-4" /></button>
                <button onClick={() => onChange({ ...value, messages: move(value.messages, i, 1) })} className="text-white/35 hover:text-white"><ArrowDown className="h-4 w-4" /></button>
                <button onClick={() => onChange({ ...value, messages: value.messages.filter((_, j) => j !== i) })} className="text-white/35 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
              </div>
              {m.channel === "email" && (preview ? <p className="mt-2 text-[12px] font-semibold text-white/70">Subject: <Blanks text={m.subject || ""} values={value.profile} preview /></p>
                : <Input value={m.subject || ""} placeholder="Subject" onChange={(e) => setMsg(i, { subject: e.target.value })} className={`mt-2 ${inputCls}`} />)}
              {preview ? <p className="mt-2 whitespace-pre-wrap text-[13px] leading-5 text-white/80"><Blanks text={m.text} values={value.profile} preview /></p>
                : <textarea rows={m.channel === "email" ? 5 : 2} value={m.text} onChange={(e) => setMsg(i, { text: e.target.value })} className={`mt-2 w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} />}
              {m.channel === "text" && !/stop/i.test(m.text) && <p className="mt-1 text-[11px] text-amber-300">Add "Reply STOP to opt out" to every text.</p>}
            </div>
          ))}
          <button onClick={() => onChange({ ...value, messages: [...value.messages, { k: `custom-${Date.now()}`, label: "New message", channel: "email", when: "", subject: "", text: "" }] })} className="flex items-center gap-1 rounded-md border border-white/15 px-3 py-1.5 text-xs text-white/75">+ Add message</button>
        </div>
      )}
    </div>
  );
}
