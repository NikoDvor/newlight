// The text that goes with an app invite (Dec 15 2026). Pure, so the app's tests can import it.
// The one-time setup link stays in the email only: the text says it's coming and where to sign in.
export function maskEmail(email: string): string {
  const [user, domain] = String(email || "").trim().split("@");
  if (!user || !domain) return "your email";
  return `${user.length <= 2 ? user[0] : user.slice(0, 2)}***@${domain}`;
}
export function inviteSms(a: { name?: string | null; inviter?: string | null; account?: string | null; position?: string | null; email: string; site?: string | null }): string {
  const first = String(a.name || "").trim().split(/\s+/)[0];
  const who = String(a.inviter || "").trim() || "NewLight";
  const where = String(a.account || "").trim() || "NewLight";
  const as = String(a.position || "").trim();
  const site = String(a.site || "https://newlight-app.com").replace(/^https?:\/\//, "").replace(/\/$/, "");
  return `${first ? `Hi ${first}, ` : ""}${who} invited you to ${where}'s app${as ? ` as ${as}` : ""}. `
    + `Your setup email went to ${maskEmail(a.email)}: open it to create your password, then sign in at ${site}. `
    + `Didn't expect this? Ignore it. Reply STOP to opt out.`;
}
