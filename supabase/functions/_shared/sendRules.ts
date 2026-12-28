// Rules for what may really be sent (no runtime dependencies, so the app's tests can import it).
// Test data: anything carrying TEST_MARKER (throwaway "ZZE2E…" firms and people) is never texted, and is only
// emailed to NewLight's own addresses.
export const TEST_MARKER = "ZZE2E";
/** The one real phone test data may text (the owner's), and only from flows that ask for it (meeting messages). */
export const TEST_SMS_PHONE = "8058363557";

/** Decides whether a message may really go out. Pure, so it can be unit-tested. */
export function suppressReason(channel: "email" | "sms", to: string, content: string, opts?: { allowTestSms?: boolean }): string | null {
  const test = content.includes(TEST_MARKER);
  if (channel === "sms") {
    const d = to.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (d.length === 10 && d.slice(3, 6) === "555") return "555 test number: text not sent";
    if (test && !(opts?.allowTestSms && d === TEST_SMS_PHONE)) return `test data (${TEST_MARKER}): text not sent`;
    return null;
  }
  if (test && !/@newlightgen\.com$/i.test(to.trim())) return `test data (${TEST_MARKER}): email only goes to newlightgen.com addresses`;
  return null;
}

/** Dec 28 2026: a firm's message to a prospect or client (not to its own staff): checked against the firm's
 *  do-not-contact list and, for email, given an unsubscribe link. Sign-in codes, invites and reports are not. */
export function isProspectSend(template: string, meta?: Record<string, unknown>): boolean {
  return /^[0-9a-f-]{36}$/i.test(String(meta?.client_id ?? "")) && /^firm-(meeting|outreach)-/.test(template);
}
