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
