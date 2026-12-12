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
