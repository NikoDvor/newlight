// Dec 31 2026: the "Where was it lost?" choices in the lost-lead form — one per past meeting, numbered per step
// (Intro call #1, Intro call #2 after a reschedule, Follow-up meeting #1 …), newest last.
import { meetingStepName, type LeadMeeting } from "@/lib/lostReasons";

export function lostStageOptions(past: LeadMeeting[], firmType?: string | null): { id: string; label: string }[] {
  const n: Record<string, number> = {};
  return past.map((m) => {
    const k = m.meeting_kind === "closing" ? "closing" : m.meeting_kind || "discovery";
    n[k] = (n[k] || 0) + 1;
    const d = new Date(m.starts_at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return { id: m.id, label: `${meetingStepName(k, n[k], firmType)} · ${d}${m.attendance === "no_show" ? " (no-show)" : ""}` };
  });
}
