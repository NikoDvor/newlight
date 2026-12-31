// Lost lead (Dec 31 2026, Niko: "form 4"): close a lead out with where it was lost (the meeting stage), why (one main
// reason from the firm's own list, plus any others), the objections they raised, and notes. It files the loss the
// same way the meeting outcome sheet does, so every number already built on outcomes picks it up:
//  · picked meeting → its bdr_meeting_outcomes row becomes result 'lost' (insert if none; one row per meeting) →
//    Statistics → Losses (where / which meeting / why), close rates by meeting, By salesman (rep_user_id);
//  · "before any meeting" → only the lead closes (dead_stage stamped 'cold' by nl_lead_stamp_dead);
//  · objections → nl_bdr_objections (Statistics → Losses → objections, the person's stats);
//  · the lead → status closed_lost + closed_out_reason + outcome_history, and a note on its timeline.
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { lostReasonsFor, lostReasonLabel, meetingStepName, meetingTally, objectionsFor, sideOfLane, type LeadMeeting } from "@/lib/lostReasons";
import { lostStageOptions } from "@/lib/lostStage";

const db = supabase as any;
const BEFORE = "__before__";

export function LostLeadDialog({ leadId, open, onOpenChange, onDone }: { leadId: string; open: boolean; onOpenChange: (o: boolean) => void; onDone?: () => void }) {
  const scope = getAccountScope();
  const [lead, setLead] = useState<any>(null);
  const [meetings, setMeetings] = useState<LeadMeeting[]>([]);
  const [outcomes, setOutcomes] = useState<Record<string, { id: string; result: string }>>({});
  const [stage, setStage] = useState<string>("");
  const [primary, setPrimary] = useState("");
  const [others, setOthers] = useState<string[]>([]);
  const [objs, setObjs] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !leadId) return;
    setPrimary(""); setOthers([]); setObjs([]); setNotes(""); setStage("");
    (async () => {
      const [{ data: l }, { data: ms }] = await Promise.all([
        db.from("nl_bdr_leads").select("id, business_name, owner_name, signal_lane, status, pipeline_stage, outcome_history, dead_at").eq("id", leadId).maybeSingle(),
        db.from("bdr_calendar_events").select("id, meeting_kind, attempt_number, meeting_sequence, followup_number, starts_at, attendance, source, title").eq("lead_id", leadId).order("starts_at"),
      ]);
      setLead(l || null);
      const list = (ms || []) as LeadMeeting[];
      setMeetings(list);
      const ids = list.map((m) => m.id);
      if (ids.length) {
        const { data: os } = await db.from("bdr_meeting_outcomes").select("id, event_id, result").in("event_id", ids);
        setOutcomes(Object.fromEntries(((os || []) as any[]).map((o) => [o.event_id, { id: o.id, result: o.result }])));
      } else setOutcomes({});
    })().catch(() => {});
  }, [open, leadId]);

  const side = sideOfLane(lead?.signal_lane);
  const reasons = lostReasonsFor(scope?.firmType, side);
  const objections = objectionsFor(scope?.firmType, side);
  const tally = useMemo(() => meetingTally(meetings), [meetings]);
  const options = useMemo(() => lostStageOptions(tally.past, scope?.firmType), [tally.past, scope?.firmType]);
  useEffect(() => { if (!stage && lead) setStage(options.length ? options[options.length - 1].id : BEFORE); }, [options, lead]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (list: string[], set: (v: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const chip = (on: boolean) => `rounded-full border px-2.5 py-1 text-[12px] ${on ? "border-sky-400/60 bg-sky-400/15 text-white" : "border-white/15 text-white/60 hover:text-white"}`;

  const save = async () => {
    if (!primary) { toast({ title: "Pick the main reason", variant: "destructive" }); return; }
    if (!lead) return;
    setBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const ev = stage === BEFORE ? null : meetings.find((m) => m.id === stage) || null;
      const opt = options.find((o) => o.id === stage);
      const stageText = ev && opt ? opt.label : "before any meeting (calls only)";
      const all = [primary, ...others.filter((x) => x !== primary)];
      if (ev) {
        const kind = ["discovery", "closing", "onboarding", "check_in"].includes(ev.meeting_kind || "") ? ev.meeting_kind : "discovery";
        const existing = outcomes[ev.id];
        const row = { result: "lost", primary_lost_reason: primary, lost_reasons: all, notes: notes.trim() || null };
        if (existing) {
          const { error } = await db.from("bdr_meeting_outcomes").update(row).eq("id", existing.id);
          if (error) throw new Error(error.message);
        } else {
          const { error } = await db.from("bdr_meeting_outcomes").insert({
            ...row, client_id: scope?.clientId ?? null, event_id: ev.id, lead_id: lead.id, rep_user_id: user?.id,
            meeting_kind: kind, attempt_number: ev.attempt_number ?? 1, meeting_sequence: ev.meeting_sequence ?? null,
            followup_number: ev.followup_number ?? 0, attendance: ev.attendance === "no_show" ? "no_show" : "attended",
          });
          if (error) throw new Error(error.message);
          if (!ev.attendance || ev.attendance === "pending") await db.from("bdr_calendar_events").update({ attendance: "attended" }).eq("id", ev.id);
        }
      }
      if (objs.length) {
        await db.from("nl_bdr_objections").insert(objs.map((c) => ({
          user_id: user?.id, lead_id: lead.id, objection_category: c, outcome_logged: `Lost — ${stageText}`,
          business_name: lead.business_name ?? null, meeting_kind: ev && ["discovery", "closing"].includes(ev.meeting_kind || "") ? ev.meeting_kind : null, client_id: scope?.clientId ?? null,
        }))).then(() => {}, () => {});
      }
      const label = `Lost ${ev ? `at ${stageText}` : stageText} — ${lostReasonLabel(primary)}`;
      const history = Array.isArray(lead.outcome_history) ? lead.outcome_history : [];
      const { error: le } = await db.from("nl_bdr_leads").update({
        status: "closed_lost", closed_out_reason: label,
        outcome_history: [...history, { label, timestamp: new Date().toISOString(), meeting_kind: ev?.meeting_kind ?? null, reasons: all, objections: objs }],
      }).eq("id", lead.id);
      if (le) throw new Error(le.message);
      const body = [label, others.length ? `Also: ${others.filter((x) => x !== primary).map(lostReasonLabel).join(", ")}` : "", objs.length ? `Objections: ${objs.map((k) => objections[k] || k).join(", ")}` : "", notes.trim()].filter(Boolean).join("\n");
      await db.from("lead_notes").insert({ client_id: scope?.clientId ?? null, lead_id: lead.id, source: "manual", category: "general", body, author: user?.id }).then(() => {}, () => {});
      toast({ title: "Marked lost", description: label });
      onOpenChange(false);
      onDone?.();
    } catch (e: any) {
      toast({ title: "Couldn't save", description: e?.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle>Lost lead{lead?.business_name ? ` · ${lead.business_name}` : ""}</DialogTitle></DialogHeader>
        {!lead ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-white/40" /> : (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <p className="font-semibold text-white">Meetings with {side === "candidate" ? "this advisor" : "this lead"}: {tally.total}</p>
              <p className="mt-0.5 text-[12px] text-white/60">{tally.held} held · {tally.noShows} no-show{tally.noShows === 1 ? "" : "s"} · {tally.rescheduled} rescheduled · {tally.upcoming} upcoming</p>
              {tally.past.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-[12px] text-white/70">
                  {tally.past.map((m, i) => (
                    <li key={m.id}>{options[i]?.label || meetingStepName(m.meeting_kind, i + 1, scope?.firmType)}{outcomes[m.id] ? ` · ${outcomes[m.id].result === "lost" ? "lost" : outcomes[m.id].result === "won" ? "moved forward" : outcomes[m.id].result.replace("_", " ")}` : ""}</li>
                  ))}
                </ul>
              )}
              {lead.dead_at && <p className="mt-2 text-[12px] text-amber-200">Already marked lost. Saving again updates the reason.</p>}
            </div>

            <label className="block">
              <span className="text-[12px] font-semibold text-white/70">Where was it lost? *</span>
              <select value={stage} onChange={(e) => setStage(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-transparent px-3 py-2 text-white">
                <option value={BEFORE} className="bg-slate-900">Before any meeting (calls only)</option>
                {options.map((o) => <option key={o.id} value={o.id} className="bg-slate-900">{o.label}</option>)}
              </select>
              <span className="mt-1 block text-[11px] text-white/45">Counts toward the close rate for that meeting and the overall close rate, for you and the team.</span>
            </label>

            <label className="block">
              <span className="text-[12px] font-semibold text-white/70">Main reason *</span>
              <select value={primary} onChange={(e) => setPrimary(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-transparent px-3 py-2 text-white">
                <option value="" className="bg-slate-900">Pick the main reason…</option>
                {Object.entries(reasons).map(([k, l]) => <option key={k} value={k} className="bg-slate-900">{l}</option>)}
              </select>
            </label>

            <div>
              <span className="text-[12px] font-semibold text-white/70">Any other reasons</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {Object.entries(reasons).filter(([k]) => k !== primary).map(([k, l]) => <button type="button" key={k} className={chip(others.includes(k))} onClick={() => toggle(others, setOthers, k)}>{l}</button>)}
              </div>
            </div>

            <div>
              <span className="text-[12px] font-semibold text-white/70">Objections they raised</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {Object.entries(objections).map(([k, l]) => <button type="button" key={k} className={chip(objs.includes(k))} onClick={() => toggle(objs, setObjs, k)}>{l}</button>)}
              </div>
            </div>

            <label className="block">
              <span className="text-[12px] font-semibold text-white/70">Additional notes</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-white/15 bg-transparent px-3 py-2 text-white" placeholder="What happened, in your words" />
            </label>

            <Button onClick={save} disabled={busy || !primary} className="w-full bg-red-500/80 hover:bg-red-500">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Mark lost"}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default LostLeadDialog;
