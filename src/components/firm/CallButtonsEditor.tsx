// Call buttons on Team → Training (Dec 31 2026, Niko): owners rename, add and remove the Dialer's answer and
// objection buttons. Saved as firm_templates kind 'call_outcomes' { firm: [...], candidate: [...] }; the core buttons
// (Won, Lost, Schedule Callback, no answer, voicemail, gatekeeper…) always stay. Rules: withCustom in src/lib/bdrOutcomes.ts.
import { useEffect, useState } from "react";
import { ChevronDown, ListChecks, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import {
  editableDefaults, isCoreOutcome, outcomesFor, PERSON_OUTCOMES, RECRUITER_CANDIDATE_OUTCOMES, RECRUITER_OUTCOMES,
  setCustomOutcomes, type CustomOutcome, type CustomOutcomes,
} from "@/lib/bdrOutcomes";

const db = supabase as any;
const card = { background: "hsla(218,42%,10%,.7)" };
const inp = "h-8 rounded-md border border-white/10 bg-white/5 px-2 text-xs text-white";

export function CallButtonsEditor({ canEdit }: { canEdit: boolean }) {
  const scope = getAccountScope();
  const recruiter = scope?.firmType === "recruiter";
  const baseFirm = recruiter ? RECRUITER_OUTCOMES : PERSON_OUTCOMES;
  const sides: { k: "firm" | "candidate"; label: string; base: typeof RECRUITER_OUTCOMES }[] = recruiter
    ? [{ k: "firm", label: "Calls to hiring firms", base: RECRUITER_OUTCOMES }, { k: "candidate", label: "Calls to advisors", base: RECRUITER_CANDIDATE_OUTCOMES }]
    : [{ k: "firm", label: "Your calls", base: baseFirm }];
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<Record<string, CustomOutcome[]>>({});
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!scope?.clientId) return;
    db.from("firm_templates").select("content").eq("client_id", scope.clientId).eq("kind", "call_outcomes").maybeSingle()
      .then(({ data }: any) => {
        const c = (data?.content || {}) as CustomOutcomes;
        const l: Record<string, CustomOutcome[]> = {};
        for (const s of sides) l[s.k] = (c[s.k] && c[s.k]!.length ? c[s.k]! : editableDefaults(s.base)).map((x) => ({ ...x }));
        setLists(l); setSaved(JSON.stringify(l));
      });
  }, [scope?.clientId]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = JSON.stringify(lists) !== saved;
  const up = (k: string, i: number, p: Partial<CustomOutcome>) => setLists({ ...lists, [k]: lists[k].map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const add = (k: string) => setLists({ ...lists, [k]: [...(lists[k] || []), { label: "", category: "objection" }] });
  const del = (k: string, i: number) => setLists({ ...lists, [k]: lists[k].filter((_, j) => j !== i) });
  const save = async () => {
    if (!scope?.clientId) return;
    const content: CustomOutcomes = {};
    for (const s of sides) {
      const core = new Set(s.base.filter(isCoreOutcome).map((o) => o.label.toLowerCase()));
      const clean = (lists[s.k] || []).map((x) => ({ label: x.label.trim().slice(0, 40), category: x.category })).filter((x) => x.label && !core.has(x.label.toLowerCase()));
      content[s.k] = clean;
    }
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("firm_templates").upsert({ client_id: scope.clientId, kind: "call_outcomes", content, updated_by: u.user?.id || null, updated_at: new Date().toISOString() }, { onConflict: "client_id,kind" });
    setBusy(false);
    if (error) return toast.error(error.message);
    setCustomOutcomes(content);
    const l: Record<string, CustomOutcome[]> = {}; for (const s of sides) l[s.k] = content[s.k] || [];
    setLists(l); setSaved(JSON.stringify(l));
    toast.success("Call buttons saved. The Dialer uses them right away.");
  };

  const count = sides.reduce((n, s) => n + (lists[s.k]?.length || 0), 0);
  return (
    <div id="call-buttons" className="scroll-mt-24 rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 text-left">
        <ListChecks className="h-4 w-4 text-white/60" />
        <span className="text-sm font-semibold text-white">Call buttons</span>
        <span className="text-[11px] text-white/45">{count} answer and objection buttons on the Dialer</span>
        <ChevronDown className={`ml-auto h-4 w-4 text-white/50 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-3 space-y-4">
          <p className="text-[12px] text-white/55">The buttons your team taps after a call, and the counts at the top of the Dialer. <b className="text-white/80">Good sign</b> buttons count as interest; <b className="text-white/80">Objection</b> buttons feed your objection stats. Won, Lost, Schedule Callback, no answer, voicemail and the front-desk buttons always stay.</p>
          <div className={`grid gap-4 ${sides.length > 1 ? "lg:grid-cols-2" : ""}`}>
            {sides.map((s) => (
              <div key={s.k} className="rounded-xl border border-white/10 p-3">
                <p className="text-xs font-semibold text-white">{s.label}</p>
                <p className="mt-1 text-[11px] text-white/40">Always there: {s.base.filter(isCoreOutcome).map((o) => o.label).join(", ")}</p>
                <div className="mt-2 space-y-1.5">
                  {(lists[s.k] || []).map((x, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <input className={`${inp} flex-1`} disabled={!canEdit} value={x.label} placeholder="Button name" onChange={(e) => up(s.k, i, { label: e.target.value })} />
                      <select className={inp} disabled={!canEdit} value={x.category} onChange={(e) => up(s.k, i, { category: e.target.value as CustomOutcome["category"] })}>
                        <option value="positive" className="bg-[hsl(220,35%,12%)]">Good sign</option>
                        <option value="objection" className="bg-[hsl(220,35%,12%)]">Objection</option>
                      </select>
                      {canEdit && <button type="button" onClick={() => del(s.k, i)} className="rounded p-1 text-white/40 hover:text-red-300" aria-label="Remove button"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  ))}
                </div>
                {canEdit && <button type="button" onClick={() => add(s.k)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300"><Plus className="h-3 w-3" />Add a button</button>}
              </div>
            ))}
          </div>
          {canEdit && (
            <div className="flex gap-2">
              <button type="button" disabled={busy || !dirty} onClick={save} className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[hsl(220,40%,12%)] disabled:opacity-40">{busy ? "Saving…" : "Save buttons"}</button>
              {dirty && <button type="button" onClick={() => setLists(JSON.parse(saved))} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75">Undo changes</button>}
            </div>
          )}
          <p className="text-[11px] text-white/35">Past calls keep the button name they were logged with.</p>
        </div>
      )}
    </div>
  );
}

// Re-exported for tests: the Dialer's list for an account after edits.
export const dialerButtons = (firmType: string) => outcomesFor(firmType).map((o) => o.label);
