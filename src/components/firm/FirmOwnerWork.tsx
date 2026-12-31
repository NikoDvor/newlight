// Dec 30 2026 (Niko): an owner who also works his own leads has no separate My Work → Dashboard. AI Insights shows the
// parts of it that aren't already on AI Insights: his own scorecard and meetings waiting for an outcome. Forms (booking link
// included) live in Forms & Booking, the calendar's and the Dialer's Forms menu — never on AI Insights (Niko, Dec 30). Salespeople keep their own Dashboard.
import { useFirmSession } from "@/lib/firmTeam";
import { isSalesperson } from "@/lib/firmModules";
import { RepScorecard } from "@/components/employee/RepScorecard";
import { MeetingsNeedingOutcomeCard } from "@/components/employee/MeetingOutcomeSheet";
import { FirmTodos } from "@/components/firm/FirmTodos";

// Dec 30 2026 (Niko): the scorecard moved to Statistics (part="scorecard"); AI Insights keeps the to-dos and the
// meetings waiting for an outcome (part="work").
export function FirmOwnerWork({ part = "work" }: { part?: "work" | "scorecard" } = {}) {
  const s = useFirmSession();
  if (s?.position && isSalesperson(s.position)) return null;
  if (part === "scorecard") return s?.sells ? <div className="mx-auto mb-4 max-w-7xl"><RepScorecard /></div> : null;
  if (!s?.sells) return <div className="mx-auto mb-4 max-w-7xl"><FirmTodos /></div>;
  return (
    <div className="mx-auto mb-4 max-w-7xl space-y-4">
      <FirmTodos />
      <MeetingsNeedingOutcomeCard />
    </div>
  );
}
