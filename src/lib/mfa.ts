// Two-factor login for firm users (Dec 23 2026, Niko): an authenticator-app code on top of the password, required for
// every person who signs in to a real firm account (FTC Safeguards Rule, NYDFS Part 500, every firm's vendor review).
// NewLight admins and demo firms are not gated here. Pure; tested in src/test/mfa.test.ts.

/** Roles a firm's own people sign in with (see FIRM_INVITE_ROLES in src/lib/accountScope.ts). */
export const FIRM_USER_ROLES: ReadonlySet<string> = new Set(["client_owner", "client_team"]);

/** Does this person need a second factor before the firm account opens? */
export function mfaRequired(p: { isAdmin: boolean; role: string | null | undefined; firmIsDemo: boolean | null | undefined }): boolean {
  return !p.isAdmin && FIRM_USER_ROLES.has(String(p.role || "")) && !p.firmIsDemo;
}

export interface FactorLite { id: string; status: string; factor_type?: string }
export type MfaStep = "ok" | "challenge" | "enroll";

/** What the sign-in screen shows: done (session already at aal2), enter a code (a verified app), or set one up. */
export function mfaStep(currentLevel: string | null | undefined, factors: FactorLite[]): MfaStep {
  if (currentLevel === "aal2") return "ok";
  return factors.some((f) => f.status === "verified" && (f.factor_type || "totp") === "totp") ? "challenge" : "enroll";
}

/** Half-finished setups left from an earlier visit (unverified apps) are removed before a new one starts. */
export const staleFactors = (factors: FactorLite[]) => factors.filter((f) => f.status !== "verified");

/** A code as typed: digits only, at most 6. Valid when exactly 6. */
export const cleanCode = (s: string) => String(s || "").replace(/\D/g, "").slice(0, 6);
export const codeReady = (s: string) => cleanCode(s).length === 6;

/** Minutes without activity before a firm user is signed out.
 *  Dec 31 2026 (Niko): Mike was signed out while working — an idle tab from his invite link hit 30 minutes and its
 *  sign-out ended every session. Now 12 hours (same as a two-step code's session), counted across all of the person's
 *  tabs, and a sign-out for being idle ends only this browser's session. */
export const IDLE_MINUTES = 12 * 60;
/** Last activity in any tab of this browser (ms), shared through localStorage. */
export const ACTIVITY_KEY = "nl-last-activity";
/** Signed out when the last activity is older than the limit. */
export const idleExpired = (lastActivityMs: number, nowMs: number, minutes = IDLE_MINUTES) => nowMs - lastActivityMs >= minutes * 60_000;

/** NewLight's own people (Dec 23 2026, Niko): admins and salesmen see company and client data, so they need the
 *  second step too. Skipped while an admin is viewing as someone else (that session is the admin's tool). */
export const STAFF_ROLES: ReadonlySet<string> = new Set(["admin", "marketing_staff", "support_staff"]);
export function staffMfaRequired(p: { isAdmin: boolean; role: string | null | undefined; viewingAs: boolean }): boolean {
  return !p.viewingAs && (p.isAdmin || STAFF_ROLES.has(String(p.role || "")));
}
/** Setup refused because two-step isn't switched on for the project: let staff in (and say so) rather than lock out. */
export const mfaSwitchedOff = (message: string | null | undefined) => /not enabled|disabled|mfa_.*not_enabled|totp.*(off|unavailable)/i.test(String(message || ""));
