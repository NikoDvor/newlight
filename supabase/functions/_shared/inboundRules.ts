// Replies saved on the record (Dec 23 2026, Niko). Firm meeting emails carry Reply-To reply+<meeting id>@<inbound
// domain> when RESEND_INBOUND_DOMAIN is set; Resend receives the reply, firm-email-inbound saves it on the lead's
// notes timeline and forwards it to the salesperson. Pure; tested in src/test/inboundRules.test.ts.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const replyAddress = (eventId: string, domain: string | null | undefined) =>
  domain && UUID.test(eventId) ? `reply+${eventId}@${domain}` : null;

/** The meeting a reply belongs to, from any of its To / Cc addresses. */
export function meetingFromAddresses(addrs: (string | null | undefined)[]): string | null {
  for (const a of addrs) {
    const m = String(a || "").toLowerCase().match(/reply\+([0-9a-f-]{36})@/);
    if (m && UUID.test(m[1])) return m[1];
  }
  return null;
}

/** The new part of a reply: drops quoted history ("On … wrote:", "> " lines, forwarded headers) and signatures' tail. */
export function replyText(body: string | null | undefined): string {
  const lines = String(body || "").replace(/\r/g, "").split("\n");
  const out: string[] = [];
  for (const l of lines) {
    if (/^\s*>/.test(l)) break;
    if (/^On .+wrote:\s*$/i.test(l.trim()) || /^-{2,}\s*Original Message/i.test(l.trim()) || /^From:\s.+/i.test(l.trim())) break;
    out.push(l);
  }
  return out.join("\n").trim().slice(0, 19000);
}

/** Svix webhook check (Resend): v1 = base64 HMAC-SHA256 of "id.timestamp.body" with the whsec_ secret; 5-minute window. */
export async function svixValid(secret: string, id: string, ts: string, body: string, sigHeader: string, nowSec = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!secret || !id || !ts || !sigHeader) return false;
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(nowSec - t) > 300) return false;
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  const want = btoa(String.fromCharCode(...mac));
  return sigHeader.split(" ").some((p) => p.split(",")[1] === want);
}

// ── Dec 26 2026 (Niko): lead-forwarding addresses. A vendor's lead email forwarded to
// leads+<source token>@<RESEND_INBOUND_DOMAIN> becomes a lead through firm_intake_add (pipe "email"). ──
export function leadTokenFromAddresses(addrs: unknown[]): string | null {
  for (const a of addrs) { const m = String(a || "").toLowerCase().match(/leads\+(nlin_[0-9a-f]{40})@/); if (m) return m[1]; }
  return null;
}
/** Pulls name, phone, email and the message out of a typical lead-notification email ("Name: …", "Phone: …"). */
export function parseLeadEmail(text: string, subject = ""): { name?: string; phone?: string; email?: string; message?: string; state?: string; zip?: string } {
  const t = String(text || "").replace(/\r/g, "");
  const field = (...labels: string[]) => { for (const l of labels) { const m = t.match(new RegExp(`^\\s*${l}\\s*[:\\-]\\s*(.+)$`, "im")); if (m) return m[1].trim(); } return undefined; };
  const first = field("first name"), last = field("last name");
  const name = field("name", "full name", "contact name", "lead name", "customer") || [first, last].filter(Boolean).join(" ") || undefined;
  const phone = field("phone", "phone number", "mobile", "cell", "telephone") || t.match(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/)?.[0];
  const email = field("email", "e-mail", "email address") || t.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  const message = field("message", "comments", "notes", "question", "what can we help with") || (subject ? `Lead email: ${subject}` : undefined);
  return { name, phone, email, message, state: field("state"), zip: field("zip", "zip code", "postal code") };
}
