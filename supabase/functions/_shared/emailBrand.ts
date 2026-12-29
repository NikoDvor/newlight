// White label emails (Dec 26 2026, Niko: NewLight's name disappears for every firm). Pure; tested in
// src/test/emailBrand.test.ts. Used by auth-email-hook (invite, reset, sign-in emails), firm-two-step and
// firm-meeting-messages. The auth templates keep NewLight's look for NewLight's own people; for a firm's people the
// rendered email is re-branded: the firm's name everywhere, its logo on top, its color on the button.
export interface EmailBrand { name: string; logo?: string | null; color?: string | null }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
export const okLogo = (u?: string | null) => !!u && /^https:\/\/[^\s"'<>]+$/i.test(u);

/** Every NewLight mention in plain text (subject, text body, SMS) becomes the firm's name. */
export function brandText(t: string, b: EmailBrand | null): string {
  if (!b) return t;
  const n = b.name;
  return t
    .replace(/NewLight Marketing · newlight-app\.com/g, n)
    .replace(/\bon NewLight\b/g, "")
    .replace(/\bThe NewLight team\b/g, n)
    .replace(/\bthe NewLight Command Center\b/g, `${n}'s app`)
    .replace(/\bNewLight Command Center\b/g, n)
    .replace(/\bNewLight's\b/g, `${n}'s`)
    .replace(/\bNewLight\b/g, n)
    .replace(/[ \t]{2,}/g, " ").replace(/ \./g, ".");
}

/** The rendered auth email HTML in the firm's look. */
export function brandHtml(html: string, b: EmailBrand | null): string {
  if (!b) return html;
  let h = html;
  // The top word-mark (<p ...>NewLight</p>) becomes the logo, or the firm's name.
  h = h.replace(/(<p[^>]*>)NewLight(<\/p>)/, (_m, open, close) =>
    okLogo(b.logo) ? `${open}<img src="${esc(b.logo!)}" alt="${esc(b.name)}" style="max-height:44px;max-width:220px">${close}` : `${open}${esc(b.name)}${close}`);
  if (b.color && HEX.test(b.color)) h = h.replace(/background-color:#4fb0f5/gi, `background-color:${b.color}`).replace(/color:#060b18(;[^"]*"[^>]*>[^<]*<\/a>)/gi, "color:#ffffff$1");
  return brandText(h, { ...b, name: esc(b.name) });
}

/** A simple branded HTML email around plain text (two-step codes, meeting messages). */
export function brandedHtmlFromText(text: string, b: EmailBrand): string {
  const color = b.color && HEX.test(b.color) ? b.color : "#1f2937";
  const top = okLogo(b.logo) ? `<img src="${esc(b.logo!)}" alt="${esc(b.name)}" style="max-height:44px;max-width:220px">` : `<strong style="font-size:18px;color:${color}">${esc(b.name)}</strong>`;
  const body = esc(text).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" style="color:' + color + '">$1</a>').replace(/\n/g, "<br>");
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px 12px;background:#f5f6f8;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif">`
    + `<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e5e7eb">`
    + `<div style="padding:18px 22px;border-bottom:3px solid ${color}">${top}</div>`
    + `<div style="padding:22px;font-size:15px;line-height:1.55;color:#111827">${body}</div></div></body></html>`;
}
