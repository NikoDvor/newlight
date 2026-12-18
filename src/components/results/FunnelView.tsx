import { useMemo } from "react";
import { Chip, DataTable, Empty, FunnelBars, HowItWorks, Kpi, Panel } from "@/components/results/ResultsParts";
import { NO_CONTACT, isOutbound, isTalk, RESULT_OPTIONS, STAGE_OPTIONS, pct, stageLabel, type ResultsData } from "@/lib/resultsData";

const uniq = (a: (string | null)[]) => new Set(a.filter(Boolean) as string[]).size;

export function FunnelView({ data, stage, setStage, result, setResult, byRep }: {
  data: ResultsData; stage: string; setStage: (s: string) => void; result: string; setResult: (s: string) => void; byRep: boolean;
}) {
  const m = useMemo(() => {
    const held = (k: string) => data.meetings.filter((o) => o.meeting_kind === k && o.attendance === "attended");
    const conv = data.calls.filter((c) => isTalk(c));
    const steps = [
      // Every logged call outcome is a call too, so dials are never fewer than calls logged (was 183% conversations).
      { label: "Dials", value: Math.max(data.dials.length, data.calls.filter(isOutbound).length), note: "calls made" },
      { label: "Conversations", value: conv.length, note: "a real person" },
      { label: "Discovery held", value: uniq(held("discovery").map((o) => o.lead_id)), note: "leads" },
      { label: "Closing held", value: uniq(held("closing").map((o) => o.lead_id)), note: "leads" },
      { label: "Paid & signed", value: data.paidLeadIds.size, note: "new clients" },
    ];
    // Meeting stage table, filtered by result.
    const kinds = stage ? [stage] : STAGE_OPTIONS.map((s) => s.key);
    const stageRows = kinds.map((k) => {
      const ev = data.events.filter((e) => e.meeting_kind === k);
      const outs = data.meetings.filter((o) => o.meeting_kind === k);
      const shown = result ? outs.filter((o) => o.result === result) : outs;
      const attended = outs.filter((o) => o.attendance === "attended").length;
      const noShow = outs.filter((o) => o.attendance === "no_show").length;
      const won = outs.filter((o) => o.result === "won").length;
      const lost = outs.filter((o) => o.result === "lost").length;
      return { k, booked: ev.length, logged: outs.length, shown: shown.length, attended, noShow, won, lost, resched: outs.filter((o) => o.result === "rescheduled").length };
    });
    // Per rep
    const reps = new Set<string>([...data.calls.map((c) => c.bdr_user_id), ...data.meetings.map((o) => o.rep_user_id), ...data.dials.map((d) => d.bdr_user_id)]);
    const repRows = Array.from(reps).map((id) => {
      const calls = data.calls.filter((c) => c.bdr_user_id === id);
      const talks = calls.filter((c) => isTalk(c)).length;
      const dials = Math.max(data.dials.filter((d) => d.bdr_user_id === id).length, calls.filter(isOutbound).length);
      const outs = data.meetings.filter((o) => o.rep_user_id === id && (!stage || o.meeting_kind === stage));
      const heldN = outs.filter((o) => o.attendance === "attended").length;
      const wonN = outs.filter((o) => o.result === "won").length;
      return { id, dials, talks, held: heldN, won: wonN };
    }).sort((a, b) => b.held - a.held || b.dials - a.dials);
    return { steps, stageRows, repRows, conv: conv.length };
  }, [data, stage, result]);

  const heldTotal = m.stageRows.reduce((a, r) => a + r.attended, 0);
  const wonTotal = m.stageRows.reduce((a, r) => a + r.won, 0);

  return (
    <div className="space-y-4">
      <HowItWorks id="funnel">
        <p><b className="text-white/80">The whole path in one view.</b> Each bar is how many made it to that step in the period you picked. The small number between bars is the share that moved on to the next step.</p>
        <p><b className="text-white/80">Dials</b> are calls placed. <b className="text-white/80">Conversations</b> are calls where a real person answered (not no answer or gatekeeper). Discovery and Closing count unique leads that actually attended. <b className="text-white/80">Paid & signed</b> are leads that became paying clients.</p>
        <p>Use the stage and result chips below to focus the meeting table. The filters at the top (salesman, date) apply to everything on this page.</p>
      </HowItWorks>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Conversation rate" value={`${pct(m.conv, m.steps[0].value)}%`} sub={`${m.conv} of ${m.steps[0].value} calls`} />
        <Kpi label="Meetings held" value={heldTotal} sub={stage ? stageLabel(stage) : "all stages"} />
        <Kpi label="Moved forward" value={`${pct(wonTotal, heldTotal)}%`} sub={`${wonTotal} won of ${heldTotal} held`} />
        <Kpi label="New clients" value={m.steps[4].value} sub="paid & signed" />
      </div>

      <Panel title="Funnel" hint="Calls to clients. Bar length is relative to the first step.">
        {data.loading ? <Empty text="Loading…" /> : m.steps[0].value === 0 && m.steps[2].value === 0 ? <Empty text="No activity in this period yet." /> : <FunnelBars steps={m.steps} />}
      </Panel>

      <Panel title="By meeting stage" hint="Booked vs held, show-up rate and outcomes for each stage.">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5"><span className="text-[11px] text-white/40 mr-1 self-center">Stage</span>
            <Chip active={!stage} onClick={() => setStage("")}>All</Chip>
            {STAGE_OPTIONS.map((s) => <Chip key={s.key} active={stage === s.key} onClick={() => setStage(stage === s.key ? "" : s.key)}>{s.label}</Chip>)}
          </div>
          <div className="flex flex-wrap gap-1.5"><span className="text-[11px] text-white/40 mr-1 self-center">Result</span>
            <Chip active={!result} onClick={() => setResult("")}>All</Chip>
            {RESULT_OPTIONS.map((r) => <Chip key={r.key} active={result === r.key} onClick={() => setResult(result === r.key ? "" : r.key)}>{r.label}</Chip>)}
          </div>
        </div>
        <DataTable
          head={["Stage", "Booked", "Held", "Show rate", result ? RESULT_OPTIONS.find((r) => r.key === result)!.label : "Won", "Lost", "Win rate"]}
          rows={m.stageRows.map((r) => [stageLabel(r.k), r.booked, r.attended, `${pct(r.attended, r.attended + r.noShow)}%`, result ? r.shown : r.won, r.lost, `${pct(r.won, r.logged)}%`])}
        />
      </Panel>

      {byRep && (
        <Panel title="By salesman" hint="Everyone side by side. Meetings follow the stage chip above.">
          <DataTable
            head={["Salesman", "Dials", "Conversations", "Talk rate", "Meetings held", "Won"]}
            rows={m.repRows.map((r) => [data.names[r.id] || "Unknown", r.dials, r.talks, `${pct(r.talks, r.dials)}%`, r.held, r.won])}
          />
        </Panel>
      )}
    </div>
  );
}
