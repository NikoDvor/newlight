// Dec 26 2026 (Niko · Dialer Wave 3): AI call notes from a recorded call — the prompt and how the answer is read.
// Pure; used by the call-intel edge function, tested in src/test/callIntel.test.ts. Facts only from the call.
export interface CallIntel {
  transcript: string; summary: string; outcome: string; next_step: string;
  gatekeeper: { name?: string; decision_maker?: string; best_time?: string } | null;
  money: { what: string; amount?: string; when?: string }[];
  objections: { objection: string; answer: string; handled: boolean }[];
  opted_out: boolean;
}

export const INTEL_PROMPT = `You are given the audio of a sales call made by a financial firm's rep. Transcribe it, then return ONLY JSON:
{"transcript":"full transcript with REP: / PROSPECT: labels","summary":"3 short lines","outcome":"one of: booked, callback, interested, not now, not interested, gatekeeper, voicemail, wrong number, asked not to be called, other","next_step":"one line","gatekeeper":{"name":"","decision_maker":"","best_time":""} or null,"money":[{"what":"e.g. old 401(k), CD maturing, inheritance, business sale, policy renewal","amount":"only if said","when":"only if said"}],"objections":[{"objection":"","answer":"what the rep said","handled":true}],"opted_out":true if the prospect asked not to be called again}.
Use only what was said on the call. Never invent amounts, names or dates.`;

/** Same JSON as INTEL_PROMPT, from a transcript made first (the transcript has no speaker labels: work them out). */
export function intelPromptFromTranscript(transcript: string): string {
  return `${INTEL_PROMPT.replace("You are given the audio of a sales call made by a financial firm's rep. Transcribe it, then return ONLY JSON:", "Below is the transcript of a sales call made by a financial firm's rep (no speaker labels; work out who is the REP and who is the PROSPECT). Return ONLY JSON:")}\n\nTRANSCRIPT:\n${transcript.slice(0, 60_000)}`;
}

export function readIntel(raw: string): CallIntel | null {
  const m = String(raw || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const s = (v: unknown, n = 2000) => String(v ?? "").slice(0, n);
    const g = j.gatekeeper && typeof j.gatekeeper === "object" ? { name: s(j.gatekeeper.name, 80) || undefined, decision_maker: s(j.gatekeeper.decision_maker, 80) || undefined, best_time: s(j.gatekeeper.best_time, 80) || undefined } : null;
    return {
      transcript: s(j.transcript, 60_000), summary: s(j.summary, 600), outcome: s(j.outcome, 40), next_step: s(j.next_step, 200),
      gatekeeper: g && (g.name || g.decision_maker || g.best_time) ? g : null,
      money: Array.isArray(j.money) ? j.money.filter((x: any) => x?.what).slice(0, 6).map((x: any) => ({ what: s(x.what, 120), amount: s(x.amount, 40) || undefined, when: s(x.when, 40) || undefined })) : [],
      objections: Array.isArray(j.objections) ? j.objections.filter((x: any) => x?.objection).slice(0, 6).map((x: any) => ({ objection: s(x.objection, 120), answer: s(x.answer, 400), handled: !!x.handled })) : [],
      opted_out: !!j.opted_out,
    };
  } catch { return null; }
}

/** The note saved on the lead's timeline. */
export function intelNote(c: CallIntel): string {
  const lines = [c.summary, c.next_step && `Next step: ${c.next_step}`,
    ...c.money.map((m) => `Money mentioned: ${m.what}${m.amount ? ` (${m.amount})` : ""}${m.when ? `, ${m.when}` : ""}`),
    c.gatekeeper && `Front desk: ${[c.gatekeeper.name, c.gatekeeper.decision_maker && `ask for ${c.gatekeeper.decision_maker}`, c.gatekeeper.best_time].filter(Boolean).join(", ")}`,
    c.opted_out && "Asked not to be called again — added to Do Not Call."];
  return lines.filter(Boolean).join("\n");
}

/** Only connected calls long enough to matter are processed. */
export const worthProcessing = (durationSec: number | null | undefined) => (Number(durationSec) || 0) >= 30;
