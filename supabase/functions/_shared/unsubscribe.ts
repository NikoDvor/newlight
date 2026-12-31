// Firm email unsubscribe links (Dec 28 2026, Niko · one opt-out list). The link carries the firm, the address and an
// HMAC of both, so nobody can unsubscribe someone else or guess links. Key: UNSUBSCRIBE_SECRET, else the service key
// (server-only either way). Pure except for the key lookup; tested in src/test/unsubscribe.test.ts.

const enc = new TextEncoder();
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function unsubSig(secret: string, clientId: string, email: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(`${clientId}|${email.trim().toLowerCase()}`))).slice(0, 32);
}

/** Constant-time compare of two short strings. */
export function sameSig(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function unsubSecret(): string | null {
  const g = (k: string) => { try { return (globalThis as any).Deno?.env.get(k) || null; } catch { return null; } };
  return g("UNSUBSCRIBE_SECRET") || g("SUPABASE_SERVICE_ROLE_KEY");
}

export async function unsubLink(base: string, clientId: string, email: string, secret = unsubSecret()): Promise<string | null> {
  if (!secret || !/^[0-9a-f-]{36}$/i.test(clientId) || !/@/.test(email)) return null;
  const q = new URLSearchParams({ c: clientId, e: email.trim().toLowerCase(), s: await unsubSig(secret, clientId, email) });
  return `${base.replace(/\/$/, "")}/functions/v1/firm-unsubscribe?${q}`;
}

/** Footer added to every firm email (HTML and text). */
// Dec 30 2026 (deep scan, CAN-SPAM): firm emails also name the sender and its postal address (clients.primary_location).
export function unsubFooter(link: string, sender?: string | null) {
  const who = String(sender || "").replace(/[<>]/g, "").trim();
  return {
    html: `<p style="margin-top:24px;font-size:12px;color:#6b7280">${who ? `${who}<br/>` : ""}Don't want these emails? <a href="${link}" style="color:#6b7280">Unsubscribe</a>.</p>`,
    text: `\n\n${who ? `${who}\n` : ""}Don't want these emails? Unsubscribe: ${link}`,
  };
}
