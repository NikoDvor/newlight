import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Chip, DataTable, Empty, HowItWorks, Kpi, Panel } from "@/components/results/ResultsParts";
import { NO_CONTACT, pct, type ResultsData } from "@/lib/resultsData";

export function ColdOutreachView({ data, outcome, setOutcome, byRep, adminLinks }: {
  data: ResultsData; outcome: string; setOutcome: (s: string) => void; byRep: boolean; adminLinks: boolean;
}) {
  const m = useMemo(() => {
    const counts = new Map<string, number>();
    data.calls.forEach((c) => counts.set(c.outcome || "—", (counts.get(c.outcome || "—") || 0) + 1));
    const list = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const shown = outcome ? data.calls.filter((c) => c.outcome === outcome) : data.calls;
    const talks = data.calls.filter((c) => !NO_CONTACT.includes(c.outcome)).length;
    const reps = Array.from(new Set(data.calls.map((c) => c.bdr_user_id)));
    const repRows = reps.map((id) => {
      const mine = data.calls.filter((c) => c.bdr_user_id === id);
      const sel = outcome ? mine.filter((c) => c.outcome === outcome) : mine;
      const t = mine.filter((c) => !NO_CONTACT.includes(c.outcome)).length;
      return { id, total: mine.length, sel: sel.length, talks: t };
    }).sort((a, b) => b.total - a.total);
    const byChannel = new Map<string, number>();
    data.texts.forEach((t) => byChannel.set(t.channel || "text", (byChannel.get(t.channel || "text") || 0) + 1));
    return { list, shown: shown.length, talks, repRows, byChannel: Array.from(byChannel.entries()) };
  }, [data, outcome]);
  const top = Math.max(1, ...m.list.map((x) => x[1]));

  return (
    <div className="space-y-4">
      <HowItWorks id="cold">
        <p><b className="text-white/80">Everything before a meeting is booked.</b> Every call a salesman logs gets one outcome (didn't answer, gatekeeper, not interested, schedule callback and so on). Texts and LinkedIn messages are counted separately.</p>
        <p>Tap an outcome chip to filter the whole page to just that outcome, and the by-salesman table shows who is getting it most. Tap it again to clear.</p>
        {adminLinks && <p>To edit message templates or see per-template response rates, open <Link className="underline text-white/80" to="/admin/outreach-stats">Text & LinkedIn</Link>. For dials, hours and quota by salesman, open <Link className="underline text-white/80" to="/admin/salesmen-performance">Salesmen Performance</Link>.</p>}
      </HowItWorks>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Calls logged" value={data.calls.length} />
        <Kpi label="Talk rate" value={`${pct(m.talks, data.calls.length)}%`} sub={`${m.talks} real conversations`} />
        <Kpi label="Callbacks set" value={data.calls.filter((c) => c.outcome === "Schedule Callback").length} sub="booked from calls" />
        <Kpi label="Texts & messages" value={data.texts.length} sub={m.byChannel.map(([c, n]) => `${n} ${c}`).join(" · ") || "none yet"} />
      </div>

      <Panel title="Call outcomes" hint={outcome ? `Showing only "${outcome}": ${m.shown} calls` : "Tap an outcome to filter."}>
        {data.loading ? <Empty text="Loading…" /> : !m.list.length ? <Empty text="No calls logged in this period." /> : (
          <>
            <div className="flex flex-wrap gap-1.5">
              <Chip active={!outcome} onClick={() => setOutcome("")} count={data.calls.length}>All</Chip>
              {m.list.map(([o, n]) => <Chip key={o} active={outcome === o} onClick={() => setOutcome(outcome === o ? "" : o)} count={n}>{o}</Chip>)}
            </div>
            <div className="space-y-1.5 pt-1">
              {m.list.map(([o, n]) => (
                <div key={o} className={`flex items-center gap-3 ${outcome && outcome !== o ? "opacity-30" : ""}`}>
                  <span className="w-40 sm:w-52 shrink-0 text-xs text-white/70 truncate">{o}</span>
                  <div className="flex-1 h-5 rounded bg-white/[0.04] overflow-hidden"><div className="h-full rounded" style={{ width: `${(n / top) * 100}%`, background: "linear-gradient(90deg, hsl(211,96%,56%), hsl(197,92%,64%))" }} /></div>
                  <span className="w-16 text-right text-xs text-white/70 tabular-nums">{n} · {pct(n, data.calls.length)}%</span>
                </div>
              ))}
            </div>
          </>
        )}
      </Panel>

      {byRep && (
        <Panel title="By salesman" hint={outcome ? `Calls with outcome "${outcome}"` : "All call outcomes"}>
          <DataTable head={["Salesman", "Calls", outcome ? `"${outcome}"` : "Conversations", "Talk rate"]}
            rows={m.repRows.map((r) => [data.names[r.id] || "Unknown", r.total, outcome ? r.sel : r.talks, `${pct(r.talks, r.total)}%`])} />
        </Panel>
      )}
    </div>
  );
}
