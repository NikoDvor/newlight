import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useResultsData } from "@/lib/resultsData";
import { FunnelView } from "@/components/results/FunnelView";
import { ColdOutreachView } from "@/components/results/ColdOutreachView";
import { HowItWorks } from "@/components/results/ResultsParts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MeetingOutcomeAnalytics from "@/components/admin/MeetingOutcomeAnalytics";
import MeetingEffortCard from "@/components/admin/MeetingEffortCard";
import { RANGE_OPTIONS, type RangeKey } from "@/components/insights/PipelineInsightsView";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { GenericPipelineDashboard } from "@/components/employee/GenericPipelineDashboard";

const TABS = [{ key: "overview", label: "Overview" }, { key: "funnel", label: "My Funnel" }, { key: "cold", label: "My Cold Outreach" }] as const;

function MyLive({ tab, range, rep }: { tab: "funnel" | "cold"; range: RangeKey; rep: string }) {
  const data = useResultsData(range, rep);
  const [stage, setStage] = useState("");
  const [result, setResult] = useState("");
  const [outcome, setOutcome] = useState("");
  return tab === "funnel"
    ? <FunnelView data={data} stage={stage} setStage={setStage} result={result} setResult={setResult} byRep={false} />
    : <ColdOutreachView data={data} outcome={outcome} setOutcome={setOutcome} byRep={false} adminLinks={false} />;
}

export default function BDRMyStats() {
  const { user } = useWorkspace();
  const [range, setRange] = useState<RangeKey>("90");
  const [sp, setSp] = useSearchParams();
  const tab = (TABS.find((t) => t.key === sp.get("tab"))?.key ?? "overview") as (typeof TABS)[number]["key"];

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">My Stats</h1>
          <p className="text-xs text-white/50">Your meeting outcomes, close rates, objections, training and activity.</p>
        </div>
        <Select value={range} onValueChange={(v) => setRange(v as RangeKey)}>
          <SelectTrigger className="w-[170px] h-9 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {RANGE_OPTIONS.map((o) => <SelectItem key={o.key} value={o.key} className="text-xs">{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="inline-flex max-w-full overflow-x-auto rounded-xl p-1 bg-white/[0.04] border border-white/10">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => setSp(t.key === "overview" ? {} : { tab: t.key })}
            className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${tab === t.key ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>{t.label}</button>
        ))}
      </div>
      {user?.id && tab !== "overview" ? <MyLive key={`${tab}-${range}`} tab={tab} range={range} rep={user.id} /> : user?.id ? (
        <>
          <HowItWorks id="mystats">
            <p><b className="text-white/80">Your numbers only.</b> This page shows your meeting results and close rates from the meetings you log after each one.</p>
            <p>Use <b className="text-white/80">My Funnel</b> to see your path from calls to clients, and <b className="text-white/80">My Cold Outreach</b> to see your call outcomes. Change the date at the top right.</p>
          </HowItWorks>
          <MeetingEffortCard range={range} title="My meeting effort vs team average" />
          <MeetingOutcomeAnalytics range={range} repFilter={user.id} reps={[]} onRepSelect={() => {}} repUserId={user.id} />
          {/* Month stats, objections, outcomes, practice, training, activity (moved from the home page) */}
          <GenericPipelineDashboard section="stats" />
        </>
      ) : (
        <p className="text-sm text-white/50">Sign in to see your stats.</p>
      )}
    </div>
  );
}
