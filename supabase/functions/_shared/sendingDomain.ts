// A firm's own sending domain (Dec 23 2026, Niko): emails to its prospects come from @theirfirm.com once the domain
// is verified with Resend; until then they come from NewLight's address under the firm's name. Pure; tested in
// src/test/sendingDomain.test.ts.

/** A bare domain the firm owns: lower case, no scheme, no path, at least one dot, not NewLight's own. */
export function cleanDomain(input: string | null | undefined): string | null {
  const d = String(input || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(d)) return null;
  if (/(^|\.)(newlightgen\.com|newlight-app\.com|gmail\.com|outlook\.com|yahoo\.com|hotmail\.com|icloud\.com)$/.test(d)) return null;
  return d;
}

/** The mailbox name before the @ (e.g. "team", "info"). */
export const cleanLocal = (s: string | null | undefined) => {
  const v = String(s || "team").trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{0,40}$/.test(v) ? v : "team";
};

/** The From address for a firm's messages: its own verified domain, else null (NewLight's address is used). */
export function firmFromAddress(s: { sending_domain?: string | null; sending_domain_status?: string | null; sending_local?: string | null } | null | undefined): string | null {
  if (!s || s.sending_domain_status !== "verified") return null;
  const d = cleanDomain(s.sending_domain);
  return d ? `${cleanLocal(s.sending_local)}@${d}` : null;
}

/** Resend's domain status, in the words shown to people. */
export const domainStatusWord = (st: string | null | undefined) =>
  st === "verified" ? "Verified: emails come from your domain" : st === "pending" ? "Waiting for the DNS records" : st === "failed" || st === "temporary_failure" ? "Not verified yet: check the records" : "Not set up";
