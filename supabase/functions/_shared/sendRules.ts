// Rules for what may really be sent (no runtime dependencies, so the app's tests can import it).
// Test data: anything carrying TEST_MARKER (throwaway "ZZE2E…" firms and people) is never texted, and is only
// emailed to NewLight's own addresses.
export const TEST_MARKER = "ZZE2E";

/** Decides whether a message may really go out. Pure, so it can be unit-tested. */
export function suppressReason(channel: "email" | "sms", to: string, content: string): string | null {
  const test = content.includes(TEST_MARKER);
  if (channel === "sms") {
    if (test) return `test data (${TEST_MARKER}): text not sent`;
    const d = to.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (d.length === 10 && d.slice(3, 6) === "555") return "555 test number: text not sent";
    return null;
  }
  if (test && !/@newlightgen\.com$/i.test(to.trim())) return `test data (${TEST_MARKER}): email only goes to newlightgen.com addresses`;
  return null;
}
