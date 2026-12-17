import { ArrowUp, ArrowDown, Trash2, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FIELD_TYPES, type FormField, type FieldType } from "@/lib/firmForms";

const inputCls = "bg-white/[0.06] border-white/10 text-white placeholder:text-white/30";
const HAS_OPTIONS: FieldType[] = ["select", "multiselect"];

/** Edits a form's fields in place: label, type, required, options, help. Shared by Activation Meeting (4) and the firm's Forms page. */
export function FormFieldsEditor({ fields, onChange, compact }: { fields: FormField[]; onChange: (f: FormField[]) => void; compact?: boolean }) {
  const set = (i: number, patch: Partial<FormField>) => onChange(fields.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => { const n = [...fields]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const add = () => onChange([...fields, { id: `f${Date.now().toString(36)}`, label: "New question", type: "text" }]);

  return (
    <div className="space-y-2">
      {fields.map((x, i) => (
        <div key={x.id} className={`rounded-xl border p-3 ${x.type === "heading" ? "border-[hsla(197,92%,60%,.3)] bg-[hsla(197,92%,60%,.06)]" : "border-white/10 bg-white/[0.03]"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Input value={x.label} onChange={(e) => set(i, { label: e.target.value })} className={`flex-1 min-w-[12rem] ${inputCls} ${x.type === "heading" ? "font-semibold" : ""}`} />
            <select value={x.type} onChange={(e) => set(i, { type: e.target.value as FieldType, options: HAS_OPTIONS.includes(e.target.value as FieldType) ? (x.options?.length ? x.options : ["Option 1", "Option 2"]) : undefined })}
              className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-2 text-xs text-white">
              {FIELD_TYPES.map((t) => <option key={t.k} value={t.k} className="bg-[hsl(220,35%,12%)]">{t.l}</option>)}
            </select>
            {x.type !== "heading" && (
              <label className="flex items-center gap-1 text-[11px] text-white/60">
                <input type="checkbox" checked={!!x.required} onChange={(e) => set(i, { required: e.target.checked })} /> Required
              </label>
            )}
            <div className="flex gap-1">
              <button type="button" onClick={() => move(i, -1)} className="text-white/35 hover:text-white"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" onClick={() => move(i, 1)} className="text-white/35 hover:text-white"><ArrowDown className="h-4 w-4" /></button>
              <button type="button" onClick={() => onChange(fields.filter((_, j) => j !== i))} className="text-white/35 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
          {!compact && HAS_OPTIONS.includes(x.type) && (
            <Input value={(x.options || []).join(", ")} onChange={(e) => set(i, { options: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) })}
              placeholder="Options, separated by commas" className={`mt-2 text-xs ${inputCls}`} />
          )}
          {!compact && x.type !== "heading" && (
            <Input value={x.help || ""} onChange={(e) => set(i, { help: e.target.value || undefined })} placeholder="Help text (optional)" className={`mt-2 text-xs ${inputCls}`} />
          )}
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={add} className="border-white/15 bg-transparent text-white"><Plus className="h-3.5 w-3.5 mr-1" /> Add question</Button>
    </div>
  );
}

/** Renders a form for filling in (public page and preview). */
export function FormRenderer({ fields, answers, onAnswer, disabled }: { fields: FormField[]; answers: Record<string, any>; onAnswer: (id: string, v: any) => void; disabled?: boolean }) {
  const base = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400";
  return (
    <div className="space-y-4">
      {fields.map((x) => {
        if (x.type === "heading") return <p key={x.id} className="pt-2 text-sm font-bold text-slate-800 border-b border-slate-200 pb-1">{x.label}</p>;
        const v = answers[x.id];
        const label = <span className="block text-sm font-medium text-slate-700 mb-1">{x.label}{x.required && <span className="text-red-500"> *</span>}</span>;
        const help = x.help && <span className="block text-xs text-slate-500 mt-1">{x.help}</span>;
        if (x.type === "consent") return (
          <label key={x.id} className="flex items-start gap-2 text-xs text-slate-600">
            <input type="checkbox" disabled={disabled} checked={!!v} onChange={(e) => onAnswer(x.id, e.target.checked)} className="mt-0.5" /> <span>{x.label}{x.required && <span className="text-red-500"> *</span>}</span>
          </label>
        );
        if (x.type === "textarea") return <label key={x.id} className="block">{label}<textarea disabled={disabled} rows={3} value={v || ""} onChange={(e) => onAnswer(x.id, e.target.value)} className={base} />{help}</label>;
        if (x.type === "select") return (
          <label key={x.id} className="block">{label}
            <select disabled={disabled} value={v || ""} onChange={(e) => onAnswer(x.id, e.target.value)} className={base}>
              <option value="">Choose…</option>{(x.options || []).map((o) => <option key={o}>{o}</option>)}
            </select>{help}</label>
        );
        if (x.type === "multiselect") return (
          <div key={x.id}>{label}
            <div className="flex flex-wrap gap-2">
              {(x.options || []).map((o) => {
                const on = Array.isArray(v) && v.includes(o);
                return <button type="button" key={o} disabled={disabled} onClick={() => onAnswer(x.id, on ? v.filter((y: string) => y !== o) : [...(v || []), o])}
                  className={`rounded-full border px-3 py-1 text-xs ${on ? "border-sky-500 bg-sky-50 text-sky-700" : "border-slate-300 text-slate-600"}`}>{o}</button>;
              })}
            </div>{help}</div>
        );
        if (x.type === "yesno") return (
          <div key={x.id}>{label}<div className="flex gap-2">{["Yes", "No"].map((o) => (
            <button type="button" key={o} disabled={disabled} onClick={() => onAnswer(x.id, o)} className={`rounded-lg border px-4 py-1.5 text-sm ${v === o ? "border-sky-500 bg-sky-50 text-sky-700" : "border-slate-300 text-slate-600"}`}>{o}</button>
          ))}</div>{help}</div>
        );
        if (x.type === "scale") return (
          <div key={x.id}>{label}<div className="flex gap-2">{[1, 2, 3, 4, 5].map((o) => (
            <button type="button" key={o} disabled={disabled} onClick={() => onAnswer(x.id, o)} className={`h-9 w-9 rounded-lg border text-sm ${v === o ? "border-sky-500 bg-sky-50 text-sky-700" : "border-slate-300 text-slate-600"}`}>{o}</button>
          ))}</div>{help}</div>
        );
        const type = x.type === "email" ? "email" : x.type === "phone" ? "tel" : x.type === "date" ? "date" : x.type === "number" || x.type === "currency" ? "number" : "text";
        return <label key={x.id} className="block">{label}<input disabled={disabled} type={type} value={v ?? ""} onChange={(e) => onAnswer(x.id, e.target.value)} className={base} placeholder={x.type === "currency" ? "$" : ""} />{help}</label>;
      })}
    </div>
  );
}
