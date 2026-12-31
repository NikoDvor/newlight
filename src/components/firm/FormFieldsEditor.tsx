import { Archive, ArchiveRestore, ArrowUp, ArrowDown, Trash2, Plus } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AUDIENCE_KEY, FIELD_TYPES, fieldsFor, hasAudiences, type Audience, type FormField, type FieldType } from "@/lib/firmForms";

const inputCls = "bg-white/[0.06] border-white/10 text-white placeholder:text-white/30";
const HAS_OPTIONS: FieldType[] = ["select", "multiselect"];

/** Edits a form's fields in place. Dec 30 2026 (Niko: "make it user friendly"): one tidy row per question — the
 *  question, what kind of answer, Required — and the extras (choices, help text) only when you open "More".
 *  Shared by Activation Meeting (4) and the firm's Forms page. */
export function FormFieldsEditor({ fields, onChange, compact, twoPath }: { fields: FormField[]; onChange: (f: FormField[]) => void; compact?: boolean; twoPath?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const set = (i: number, patch: Partial<FormField>) => onChange(fields.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => { const n = [...fields]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const add = (type: FieldType) => { const id = `f${Date.now().toString(36)}`; onChange([...fields, { id, label: type === "heading" ? "New section" : "New question", type }]); setOpen(id); };
  let q = 0;

  const archivedRows = fields.map((x, i) => ({ x, i })).filter(({ x }) => x.archived);
  return (
    <div className="space-y-1.5">
      {fields.map((x, i) => {
        if (x.archived) return null;
        const head = x.type === "heading";
        if (!head) q += 1;
        const isOpen = open === x.id;
        const needsChoices = HAS_OPTIONS.includes(x.type);
        return (
          <div key={x.id} className={`rounded-xl border ${head ? "mt-3 border-[hsla(197,92%,60%,.3)] bg-[hsla(197,92%,60%,.06)]" : "border-white/10 bg-white/[0.03]"}`}>
            <div className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="w-7 shrink-0 text-center text-[11px] text-white/40">{head ? "§" : q}</span>
              <Input value={x.label} onChange={(e) => set(i, { label: e.target.value })} placeholder={head ? "Section name" : "Type the question"}
                className={`flex-1 min-w-[12rem] h-9 ${inputCls} ${head ? "font-semibold" : ""}`} />
              {!head && (
                <select value={x.type} title="What kind of answer"
                  onChange={(e) => set(i, { type: e.target.value as FieldType, options: HAS_OPTIONS.includes(e.target.value as FieldType) ? (x.options?.length ? x.options : ["Option 1", "Option 2"]) : undefined })}
                  className="h-9 rounded-md border border-white/10 bg-white/[0.06] px-2 text-xs text-white">
                  {FIELD_TYPES.filter((t) => t.k !== "heading").map((t) => <option key={t.k} value={t.k} className="bg-[hsl(220,35%,12%)]">{t.l}</option>)}
                </select>
              )}
              {!head && (
                <button type="button" onClick={() => set(i, { required: !x.required })}
                  className={`h-9 rounded-md border px-2 text-[11px] ${x.required ? "border-amber-300/40 bg-amber-300/10 text-amber-100" : "border-white/10 text-white/45"}`}>
                  {x.required ? "Required" : "Optional"}
                </button>
              )}
              {twoPath && (
                <select value={x.audience || ""} title="Who is asked this" onChange={(e) => set(i, { audience: (e.target.value || undefined) as Audience | undefined })}
                  className={`h-9 rounded-md border px-2 text-[11px] ${x.audience === "firm" ? "border-sky-400/40 bg-sky-400/10 text-sky-100" : x.audience === "candidate" ? "border-violet-400/40 bg-violet-400/10 text-violet-100" : "border-white/10 bg-white/[0.06] text-white/70"}`}>
                  <option value="" className="bg-[hsl(220,35%,12%)]">Everyone</option>
                  <option value="firm" className="bg-[hsl(220,35%,12%)]">Firms only</option>
                  <option value="candidate" className="bg-[hsl(220,35%,12%)]">Advisors only</option>
                </select>
              )}
              {!compact && !head && (
                <button type="button" onClick={() => setOpen(isOpen ? null : x.id)} className="h-9 rounded-md border border-white/10 px-2 text-[11px] text-white/60 hover:text-white">
                  {isOpen ? "Less" : needsChoices ? `Choices (${(x.options || []).length})` : "More"}
                </button>
              )}
              <div className="flex gap-1">
                <button type="button" title="Move up" onClick={() => move(i, -1)} className="text-white/35 hover:text-white"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" title="Move down" onClick={() => move(i, 1)} className="text-white/35 hover:text-white"><ArrowDown className="h-4 w-4" /></button>
                {!head && <button type="button" title="Archive (hide it; restore any time)" onClick={() => set(i, { archived: true, required: false })} className="text-white/35 hover:text-amber-200"><Archive className="h-4 w-4" /></button>}
                <button type="button" title="Delete" onClick={() => { if (window.confirm(`Delete "${x.label}"?`)) onChange(fields.filter((_, j) => j !== i)); }} className="text-white/35 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
            {!compact && isOpen && !head && (
              <div className="space-y-2 border-t border-white/10 px-3 pb-3 pt-2 sm:pl-12">
                {needsChoices && (
                  <label className="block text-[11px] text-white/55">Choices (one per line)
                    <textarea rows={Math.min(8, Math.max(3, (x.options || []).length + 1))} value={(x.options || []).join("\n")}
                      onChange={(e) => set(i, { options: e.target.value.split("\n").map((o) => o.trim()).filter(Boolean) })}
                      className={`mt-1 w-full rounded-md border px-2 py-1.5 text-xs ${inputCls}`} />
                  </label>
                )}
                <label className="flex items-center gap-2 text-[11px] text-white/65">
                  <input type="checkbox" checked={!!x.autoOnly} onChange={(e) => set(i, { autoOnly: e.target.checked || undefined })} />
                  Only show it when it's filled in from the lead's data (never asked on your public booking page)
                </label>
                <label className="block text-[11px] text-white/55">Help text under the question (optional)
                  <Input value={x.help || ""} onChange={(e) => set(i, { help: e.target.value || undefined })} placeholder="e.g. A range is fine." className={`mt-1 text-xs ${inputCls}`} />
                </label>
              </div>
            )}
          </div>
        );
      })}
      {archivedRows.length > 0 && (
        <details className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
          <summary className="cursor-pointer text-[12px] text-white/60">Archived questions · {archivedRows.length} (hidden; restore any time)</summary>
          <div className="mt-2 space-y-1">
            {archivedRows.map(({ x, i }) => (
              <div key={x.id} className="flex items-center gap-2 text-[12px] text-white/70">
                <span className="flex-1 truncate">{x.label}{x.audience ? <span className="text-white/40"> · {x.audience === "firm" ? "firms" : "advisors"}</span> : null}</span>
                <button type="button" onClick={() => set(i, { archived: undefined })} className="rounded-md border border-white/15 px-2 py-0.5 text-[11px] text-white/85 hover:bg-white/10"><ArchiveRestore className="mr-1 inline h-3 w-3" />Restore</button>
              </div>
            ))}
          </div>
        </details>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="button" variant="outline" size="sm" onClick={() => add("text")} className="border-white/15 bg-transparent text-white"><Plus className="h-3.5 w-3.5 mr-1" /> Add a question</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => add("heading")} className="border-white/15 bg-transparent text-white/70"><Plus className="h-3.5 w-3.5 mr-1" /> Add a section</Button>
      </div>
    </div>
  );
}

/** Renders a form for filling in (public page and preview). */
export function FormRenderer({ fields: all, answers, onAnswer, disabled, lockAudience }: { fields: FormField[]; answers: Record<string, any>; onAnswer: (id: string, v: any) => void; disabled?: boolean; lockAudience?: boolean }) {
  const base = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400";
  // Dec 30 2026 (Niko): two-path forms ask "hiring or advisor?" first, then show only that path's questions.
  // The picker works in previews too (local state), so the firm can see both paths.
  const [localAud, setLocalAud] = useState<Audience | undefined>(undefined);
  const twoPath = hasAudiences(all);
  const aud = (answers[AUDIENCE_KEY] as Audience | undefined) ?? localAud;
  const fields = (twoPath ? (aud ? fieldsFor(all, aud) : []) : fieldsFor(all, undefined)).filter((x) => !x.autoOnly);
  const pick = (a: Audience) => { setLocalAud(a); onAnswer(AUDIENCE_KEY, a); };
  return (
    <div className="space-y-4">
      {/* Dec 31 2026 (Niko): a path-specific booking link (?as=firm / ?as=candidate) skips the "I am…" question. */}
      {twoPath && !(lockAudience && aud) && (
        <div>
          <span className="block text-sm font-medium text-slate-700 mb-1">I am… <span className="text-red-500">*</span></span>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["firm", "candidate"] as Audience[]).map((a) => (
              <button type="button" key={a} onClick={() => pick(a)}
                className={`rounded-lg border px-3 py-2.5 text-left text-sm font-medium ${aud === a ? "border-sky-500 bg-sky-50 text-sky-800" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}>
                {a === "firm" ? "A firm hiring advisors" : "An advisor exploring a move"}
              </button>
            ))}
          </div>
        </div>
      )}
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
