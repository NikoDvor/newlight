// Forms filled by the salesperson (Dec 23 2026, Niko: forms are filled by salesmen only, never sent to prospects).
// The salesperson fills the firm's discovery / onboarding / Scope of Appointment form during the call or meeting.
// A Medicare SOA records the beneficiary's own agreement: on a recorded call (the recording is kept) or signed in
// person; the agent never agrees for them. Pure; tested in src/test/firmFormFill.test.ts.
import { AUDIENCE_KEY, fieldsFor, hasAudiences, type FormField } from "@/lib/firmForms";

export type FillMethod = "recorded_call" | "in_person" | "video_meeting" | "phone_notes";
export const FILL_METHODS: { k: FillMethod; l: string }[] = [
  { k: "recorded_call", l: "On a recorded call" },
  { k: "video_meeting", l: "In a recorded video meeting" },
  { k: "in_person", l: "In person (they signed)" },
  { k: "phone_notes", l: "On the phone (not recorded)" },
];

const empty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0) || v === false;

/** Required questions still blank. */
export function missingRequired(fields: FormField[], answers: Record<string, unknown>): FormField[] {
  if (hasAudiences(fields) && !answers[AUDIENCE_KEY]) return [{ id: AUDIENCE_KEY, label: "Are you hiring, or an advisor?", type: "select", required: true }];
  return fieldsFor(fields, answers[AUDIENCE_KEY]).filter((f) => f.type !== "heading" && f.required && empty(answers[f.id]));
}

/** What still blocks saving a Scope of Appointment, in plain words (empty = OK to save). */
export function soaProblems(p: { method: FillMethod | null; recordingRef?: string | null; agreedAt?: string | null; meetingAt?: string | null }): string[] {
  const out: string[] = [];
  if (!p.method) out.push("Pick how they agreed");
  else if (p.method === "phone_notes") out.push("A Scope of Appointment needs a recorded call, a recorded video meeting or their signature in person");
  if ((p.method === "recorded_call" || p.method === "video_meeting") && !String(p.recordingRef || "").trim()) out.push("Add the recording (link or call ID) where they agreed");
  if (!p.agreedAt) out.push("Add when they agreed");
  if (p.agreedAt && p.meetingAt && new Date(p.agreedAt).getTime() > new Date(p.meetingAt).getTime()) out.push("They must agree before the sales meeting starts");
  return out;
}
