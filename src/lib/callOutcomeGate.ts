// Dialer outcome gate (Dec 16 2026): after a salesperson taps a number, the next call waits until that call's
// outcome is logged. Calling the same lead again is always fine (redial, another number at the firm), and a
// pending call older than PENDING_MAX_MS stops blocking so a forgotten one never locks the Dialer for good.
// No limits on when or how often a lead is called: this only asks for the result of the last call.
// Pure; tested in src/test/callOutcomeGate.test.ts.

export interface PendingCall { leadId: string; name: string; at: number }

export const PENDING_MAX_MS = 12 * 60 * 60 * 1000;
export const pendingKey = (userId: string) => `nl_pending_outcome_${userId}`;

/** Reads a stored pending call; anything malformed or too old counts as none. */
export function parsePending(raw: string | null | undefined, now = Date.now()): PendingCall | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p.leadId !== "string" || !p.leadId || typeof p.at !== "number") return null;
    if (now - p.at >= PENDING_MAX_MS || p.at > now + 60_000) return null;
    return { leadId: p.leadId, name: typeof p.name === "string" && p.name ? p.name : "your last lead", at: p.at };
  } catch {
    return null;
  }
}

/** The message to show when a call to `leadId` must wait, or null when it may go ahead. */
export function callBlockedBy(p: PendingCall | null, leadId: string, now = Date.now()): string | null {
  if (!p || p.leadId === leadId || now - p.at >= PENDING_MAX_MS) return null;
  return `Log how the call to ${p.name} went first. Pick its outcome, then make your next call.`;
}

/** Logging an outcome for the pending lead clears the gate; an outcome on any other lead leaves it. */
export function afterOutcome(p: PendingCall | null, leadId: string): PendingCall | null {
  return p && p.leadId === leadId ? null : p;
}
