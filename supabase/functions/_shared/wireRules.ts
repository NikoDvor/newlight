// Pure rules for "pay by wire" instructions (no runtime deps, so the app's tests can import it).
export type WireDetails = {
  account_name?: string | null; bank_name?: string | null; routing_number?: string | null; account_number?: string | null;
  swift_code?: string | null; bank_address?: string | null; note?: string | null;
};
export const WIRE_HELP_EMAIL = "team@newlightgen.com";
export const WIRE_HELP_PHONE = "(805) 836-3557";

const has = (s: unknown) => typeof s === "string" && s.trim().length > 0;

/** Bank details can be shown to a client only once both the routing and the account number are saved. */
export function wireReady(w: WireDetails | null | undefined): w is WireDetails {
  return !!w && has(w.routing_number) && has(w.account_number);
}

/** The bank fields a client types into their bank, in order; empty ones (e.g. no SWIFT) are left out. */
export function wireFields(w: WireDetails): [string, string][] {
  const rows: [string, string | null | undefined][] = [
    ["Beneficiary / account name", w.account_name], ["Bank name", w.bank_name], ["Bank address", w.bank_address],
    ["Routing number (ABA)", w.routing_number], ["Account number", w.account_number], ["SWIFT code (international)", w.swift_code],
  ];
  return rows.filter(([, v]) => has(v)).map(([k, v]) => [k, String(v).trim()]);
}

/** What happens once when a client chooses wire: they get the instructions, or admins are told the details are missing. */
export function wireChoiceAction(w: WireDetails | null | undefined): "email_client" | "alert_admin" {
  return wireReady(w) ? "email_client" : "alert_admin";
}

export const wireFallbackText =
  `Your wire instructions will be emailed to you within 1 business day from ${WIRE_HELP_EMAIL}. Questions: ${WIRE_HELP_PHONE} / ${WIRE_HELP_EMAIL}`;

// ─── marking a wire received ────────────────────────────────────────────────
export type WireReceipt = {
  received_on: string; amount_received: number | null; confirmation: string | null; note: string | null;
  /** True when the amount that arrived is not the amount charged. */
  mismatch: boolean;
  /** Timestamp used as the payment date everywhere (invoice, receipt, statistics). */
  paid_at: string;
};

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const clean = (s: unknown, n: number) => { const t = String(s ?? "").trim().slice(0, n); return t || null; };

/**
 * What the admin typed when marking a wire received. Blank date = today, blank amount = the charge amount.
 * A different amount needs a note; a future date is refused.
 */
export function wireReceipt(
  input: { received_on?: unknown; amount_received?: unknown; confirmation?: unknown; note?: unknown },
  chargeAmount: number | null, today: string, nowIso: string,
): { ok: true; receipt: WireReceipt } | { ok: false; error: string } {
  const on = input.received_on == null || input.received_on === "" ? today : String(input.received_on).slice(0, 10);
  if (!YMD.test(on) || Number.isNaN(Date.parse(`${on}T00:00:00Z`))) return { ok: false, error: "Date received is not a valid date" };
  if (on > today) return { ok: false, error: "Date received can't be in the future" };
  const blank = input.amount_received == null || input.amount_received === "";
  const amount = blank ? chargeAmount : Number(input.amount_received);
  if (amount != null && !(amount > 0)) return { ok: false, error: "Amount received must be more than 0" };
  const note = clean(input.note, 1000);
  const mismatch = chargeAmount != null && amount != null && Math.abs(amount - chargeAmount) >= 0.005;
  if (mismatch && !note) return { ok: false, error: "The amount received is different from the charge — add a note explaining why" };
  return {
    ok: true,
    receipt: {
      received_on: on, amount_received: amount, confirmation: clean(input.confirmation, 200), note, mismatch,
      // Midday Pacific keeps an earlier day on the right calendar date in every US time zone.
      paid_at: on === today ? nowIso : `${on}T20:00:00.000Z`,
    },
  };
}

// ─── overdue wires ──────────────────────────────────────────────────────────
export const WIRE_OVERDUE_DAYS = 3;
export function wireDaysOverdue(dueDate: string, today: string): number {
  return Math.round((Date.parse(`${today.slice(0, 10)}T00:00:00Z`) - Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`)) / 86400_000);
}
/** Admins are alerted (once) when a wire is still not in 3 days after its due date. */
export const wireIsOverdue = (dueDate: string, today: string) => wireDaysOverdue(dueDate, today) >= WIRE_OVERDUE_DAYS;
export const wireOverdueTitle = (client: string, amount: string, reference: string) =>
  `Wire from ${client} for ${amount} (ref ${reference}) is ${WIRE_OVERDUE_DAYS} days overdue`;
