// Fee agreement e-signing for a firm's own clients (Dec 31 2026, Niko · migration 0136). Pure helpers; tested in
// src/test/firmSign.test.ts. The link is /sign/<token>; only sha256(token) is stored (firm_sign_requests.token_hash).

export type SignStatus = "sent" | "viewed" | "signed" | "paid" | "void";
export interface SignRequest {
  id: string; lead_id: string | null; title: string; doc_name: string | null; doc_path: string | null; amount_due: number | null; due_on: string | null;
  signer_name: string | null; signer_email: string | null; status: SignStatus; viewed_at: string | null; signed_at: string | null; signed_name: string | null;
  signature?: string | null; paid_at: string | null; paid_amount: number | null; paid_note: string | null; created_at: string;
}

/** 32 random bytes, URL-safe. */
export function newSignToken(rand: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const b = rand(32);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function sha256Hex(text: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const signLink = (origin: string, token: string) => `${origin.replace(/\/$/, "")}/sign/${token}`;

export const money = (n: number | null | undefined) => (n == null ? "" : `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);

/** What the firm sees for a request. */
export function signStatusLabel(r: Pick<SignRequest, "status" | "viewed_at" | "signed_at" | "paid_at" | "amount_due" | "due_on">, today = new Date().toISOString().slice(0, 10)): { label: string; tone: "slate" | "sky" | "amber" | "emerald" | "rose" } {
  if (r.status === "void") return { label: "Voided", tone: "slate" };
  if (r.status === "paid" || r.paid_at) return { label: "Signed · wire received", tone: "emerald" };
  if (r.signed_at) {
    if (r.amount_due == null) return { label: "Signed", tone: "emerald" };
    return r.due_on && r.due_on < today ? { label: "Signed · wire overdue", tone: "rose" } : { label: "Signed · waiting on the wire", tone: "amber" };
  }
  return r.viewed_at ? { label: "Opened, not signed yet", tone: "sky" } : { label: "Sent, not opened yet", tone: "slate" };
}

/** The email the firm sends from its own mail app. */
export function signEmail(o: { to?: string | null; signer?: string | null; firm: string; sender?: string | null; title: string; link: string; amount?: number | null; due?: string | null }): string {
  const first = (o.signer || "").trim().split(/\s+/)[0] || "there";
  const lines = [
    `Hi ${first},`,
    "",
    `Here is our ${o.title} to review and sign online: ${o.link}`,
    "",
    "It takes a minute: open the link, read the agreement, type your name and sign.",
  ];
  if (o.amount != null) lines.push("", `The first payment of ${money(o.amount)} is due${o.due ? ` by ${fmtDay(o.due)}` : " on signing"}. Wire instructions are on the same page.`);
  lines.push("", "Thank you,", o.sender || o.firm);
  const subject = `${o.firm}: ${o.title} to sign`;
  return `mailto:${encodeURIComponent(o.to || "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
}
export function signText(o: { firm: string; title: string; link: string }): string {
  return `sms:?&body=${encodeURIComponent(`${o.firm}: here is the ${o.title} to sign online: ${o.link}`)}`;
}
export const fmtDay = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
};

/** Problems with the send form (empty = OK). */
export function sendProblems(d: { title: string; docPath: string | null; signerName: string; signerEmail: string; amount: string }): string[] {
  const out: string[] = [];
  if (!d.title.trim()) out.push("Name the agreement.");
  if (!d.docPath) out.push("Pick your agreement template or upload this client's agreement.");
  if (!d.signerName.trim()) out.push("Who signs for the client?");
  if (d.signerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(d.signerEmail.trim())) out.push("That email doesn't look right.");
  if (d.amount.trim() && !(Number(d.amount.replace(/[$,\s]/g, "")) > 0)) out.push("The first payment should be a number.");
  return out;
}
export const parseAmount = (s: string) => { const n = Number(String(s).replace(/[$,\s]/g, "")); return s.trim() && n > 0 ? Math.round(n * 100) / 100 : null; };
