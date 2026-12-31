// Dec 23 2026 (Niko): the firm Dialer's settings, chosen in Activation Meeting (4) → Phone, texting & email,
// and the five advanced options that stay OFF unless their gate passes. Plan: claude/sub-account-dialer-build-plan-2026-12-23.md.
// Pure and tested (src/test/firmDialerSettings.test.ts). Saved in the Form 4 draft (dialer) and, at activation,
// to firm_compliance_settings (calling_start/end; dialer_settings once that column exists).

export type AdvancedKey = "ai_voice" | "voicemail_drop" | "multi_line" | "ai_coaching" | "est_wealth";
export interface AdvancedOption { on: boolean; by?: string; at?: string; proof?: string; cco_signed?: boolean }

export interface DialerSettings {
  routing: "owner" | "round_robin" | "claim";
  /** Dec 31 2026 (Niko): "own" (default) — a salesperson sees only leads assigned to them (plus unclaimed ones);
   *  "team" — every salesperson sees the firm's whole list. Enforced in the database (private.firm_own_leads_ids). */
  lead_visibility?: "own" | "team";
  reassign_minutes: number;
  speed_goal_minutes: number;
  alerts: { in_app: boolean; email: boolean; sms: boolean };
  after_hours_queue: boolean;
  auto_first_email: boolean;
  cadence: { attempts: number; days: number };
  calling_start: string; calling_end: string;
  record_calls: boolean;
  /** Dec 23 2026: calls from the browser (voice-call / voice-twiml) instead of the phone's own dialer. Needs a calling number. */
  in_app_calling?: boolean;
  /** Dec 31 2026: which app phone numbers open in ("phone" default or "ringcentral"); see src/lib/callApp.ts. */
  call_app?: "phone" | "ringcentral";
  /** Dec 26 2026 (Niko): AI call notes (summary, gatekeeper, money mentioned, opt-outs) on recorded calls 30s+. Off until the firm turns it on. */
  ai_recordings?: boolean;
  /** Dec 26 2026 (Niko): AI practice prospect + Practice Vault. On by default for new firms (Dec 31 2026); rounds per rep per day. */
  practice_bot?: boolean;
  practice_daily_cap?: number;
  /** Monthly spend per lead source (manager entry) for cost per client: { "SmartAsset": 1200 }. */
  source_spend?: Record<string, number>;
  texting_allowed: boolean;
  texting?: import("./firmTexting").TextingSetup;
  medicare_gate: boolean;
  out_of_state: "block" | "warn";
  advanced: Record<AdvancedKey, AdvancedOption>;
}

const off = (): AdvancedOption => ({ on: false });
/** Defaults by firm type (research 3 (g)). */
export function defaultDialer(firmType: string | null | undefined, teamSize = 1): DialerSettings {
  const t = String(firmType || "ria");
  const ins = t === "insurance";
  const bd = t === "advisor" || t === "hybrid";
  return {
    routing: teamSize >= 3 ? "round_robin" : "owner",
    lead_visibility: "own",
    // Dec 31 2026 (Niko): the AI practice prospect is on for new firms (20 rounds per rep per day).
    practice_bot: true,
    practice_daily_cap: 20,
    reassign_minutes: ins ? 5 : 15,
    speed_goal_minutes: 5,
    alerts: { in_app: true, email: true, sms: false },
    after_hours_queue: !ins,
    auto_first_email: true,
    cadence: { attempts: 6, days: 14 },
    calling_start: "09:00", calling_end: "20:00",
    record_calls: !bd,
    texting_allowed: false,
    medicare_gate: true,
    out_of_state: ins ? "block" : "warn",
    advanced: { ai_voice: off(), voicemail_drop: off(), multi_line: off(), ai_coaching: off(), est_wealth: off() },
  };
}

export const ADVANCED: { k: AdvancedKey; label: string; risk: string; needs: string }[] = [
  { k: "ai_voice", label: "AI voice / prerecorded messages", risk: "The FCC treats AI and prerecorded voices as robocalls: each lead needs prior express written consent naming your firm.", needs: "Written consent on the lead · owner or CCO turns it on · never Medicare, cold or pool leads" },
  { k: "voicemail_drop", label: "Voicemail drop", risk: "Same rule as AI voice — a recorded message needs written consent.", needs: "Written consent on the lead · owner or CCO" },
  { k: "multi_line", label: "Multi-line dialing", risk: "Calling several numbers at once drops calls (dead air) and hurts caller reputation; FINRA caps abandoned calls at 3% for broker-dealers.", needs: "Insurance (not Medicare) only · consented or inbound leads · ≤3% abandoned" },
  { k: "ai_coaching", label: "Live AI call coaching", risk: "Prompts said on a call can count as communications that need approval (FINRA 2210).", needs: "Prompts come only from your approved scripts · CCO signs off (BD/hybrid)" },
  { k: "est_wealth", label: "Estimated wealth", risk: "Modeled wealth shown as fact is misleading and can't be used in marketing.", needs: "Always labeled \"est.\" with its source · assigned rep only" },
];

/** Can this firm turn this option on at all? (Firm-type gate; per-lead consent is checked again at dial time.) */
export function advancedAllowed(k: AdvancedKey, firmType: string | null | undefined, opt: AdvancedOption): { ok: boolean; why: string } {
  const t = String(firmType || "ria");
  const bd = t === "advisor" || t === "hybrid";
  if (k === "multi_line" && t !== "insurance") return { ok: false, why: "Insurance firms only (not broker-dealer, hybrid or RIA)." };
  if ((k === "ai_voice" || k === "voicemail_drop") && bd && !opt.cco_signed) return { ok: false, why: "Needs your CCO's sign-off for broker-dealer and hybrid firms." };
  if (k === "ai_coaching" && bd && !opt.cco_signed) return { ok: false, why: "Needs your CCO's sign-off on the prompt set." };
  if ((k === "ai_voice" || k === "voicemail_drop") && !opt.proof) return { ok: false, why: "Add where written consent is captured (form or vendor) first." };
  return { ok: true, why: "" };
}

/** Per lead at dial time: AI voice / voicemail drop / multi-line only for consented, non-Medicare, non-pool leads. */
export function advancedForLead(k: AdvancedKey, lead: { intake?: Record<string, any> | null; lead_source?: string | null; source_type?: string | null }): boolean {
  if (k === "ai_coaching" || k === "est_wealth") return true;
  const x = lead.intake || {};
  if (/medicare/i.test(String(x.product_line || ""))) return false;
  if (/pool|signal|sec|5500/i.test(`${lead.lead_source || ""} ${lead.source_type || ""}`)) return false;
  return !!(x.written_consent || x.consent_cert);
}

/** Turn an option on/off with the audit stamp; refuses when the gate fails. */
export function setAdvanced(s: DialerSettings, k: AdvancedKey, on: boolean, firmType: string | null | undefined, by: string, extra: Partial<AdvancedOption> = {}): { settings: DialerSettings; error?: string } {
  const next: AdvancedOption = { ...s.advanced[k], ...extra, on };
  if (on) { const g = advancedAllowed(k, firmType, next); if (!g.ok) return { settings: s, error: g.why }; }
  return { settings: { ...s, advanced: { ...s.advanced, [k]: { ...next, by, at: new Date().toISOString() } } } };
}
