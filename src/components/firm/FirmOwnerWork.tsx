// Dec 30 2026 (Niko): an owner who also works his own leads has no separate My Work → Dashboard. AI Insights shows the
// parts of it that aren't already on AI Insights: his own scorecard, meetings waiting for an outcome, and his booking
// link. Salespeople keep their own Dashboard.
import { useFirmSession } from "@/lib/firmTeam";
import { isSalesperson } from "@/lib/firmModules";
import { RepScorecard } from "@/components/employee/RepScorecard";
import { MeetingsNeedingOutcomeCard } from "@/components/employee/MeetingOutcomeSheet";
import { YourForms } from "@/components/employee/YourForms";

export function FirmOwnerWork() {
  const s = useFirmSession();
  if (!s?.sells || (s.position && isSalesperson(s.position))) return null;
  return (
    <div className="mx-auto mb-4 max-w-7xl space-y-4">
      <RepScorecard />
      <MeetingsNeedingOutcomeCard />
      <YourForms />
    </div>
  );
}
