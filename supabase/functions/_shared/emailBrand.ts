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

// ── Firm invite email (Dec 29 2026, Niko: "this could definitely look better") ──────────────────────────────
// A firm person's invite is its own designed email in the firm's look, not the NewLight invite re-colored: the
// firm's color on the header and button (text color picked for contrast), the position's on-screen name, no
// NewLight staff names, what happens next, a plain link fallback and the firm's own sign-in page.
export interface FirmInvite {
  brand: EmailBrand; confirmationUrl: string; fullName?: string; roleLabel?: string; role?: string;
  invitedAt?: string; signInUrl?: string | null;
}

/** The on-screen name of a stored firm position ("Agency owner / principal" → "Owner"). */
export function invitePositionName(label?: string | null): string {
  const l = String(label || "").trim();
  if (!l) return "Team member";
  if (/compliance|\bcco\b/i.test(l)) return "Compliance";
  if (/owner/i.test(l)) return "Owner";
  if (/business development/i.test(l)) return "Recruiter";
  if (/writing agent|producer/i.test(l)) return "Agent";
  if (/broker/i.test(l)) return "Broker";
  if (/sales rep \(licensed\)/i.test(l)) return "Advisor";
  if (/sales rep/i.test(l)) return "Sales rep";
  return l.replace(/\s*\(.*?\)\s*/g, " ").trim() || "Team member";
}

const firstName = (n?: string) => String(n || "").replace(/\s*\(.*?\)\s*/g, " ").trim().split(/\s+/)[0] || "";

/** Dark text on light colors, white on dark (WCAG relative luminance). */
export function textOn(hex: string): string {
  let h = hex.replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#111827" : "#ffffff";
}

export function firmInviteEmail(i: FirmInvite): { subject: string; preview: string; html: string; text: string } {
  const name = i.brand.name;
  const color = i.brand.color && HEX.test(i.brand.color) ? i.brand.color : "#1f2937";
  const ink = textOn(color);
  const first = firstName(i.fullName);
  const pos = invitePositionName(i.roleLabel);
  const owner = i.role === "client_owner" || pos === "Owner";
  const subject = owner ? `${first ? first + ", y" : "Y"}our ${name} app is ready` : `You're invited to ${name}`;
  const heading = owner ? `${first ? first + ", y" : "Y"}our ${name} app is ready` : `Welcome to ${name}${first ? ", " + first : ""}`;
  const intro = owner
    ? `Everything is set up for you. Set your password to sign in. It takes about a minute.`
    : `You've been added to the ${name} team app as ${pos}. Set your password to sign in. It takes about a minute.`;
  const preview = owner ? `Set your password to open your ${name} app.` : `Set your password to join ${name}.`;
  const steps = ["Set a password (at least 8 characters, with a number and a symbol).", "Add your mobile number.", "Enter the 6-digit sign-in code we send you."];
  const signIn = i.signInUrl && /^https:\/\//.test(i.signInUrl) ? i.signInUrl : null;
  const expiry = `${i.invitedAt ? `Sent ${i.invitedAt}. ` : ""}This link works for 24 hours. If it has expired, ask ${owner ? "your account contact" : "your manager"} to resend it.`;
  const top = okLogo(i.brand.logo)
    ? `<img src="${esc(i.brand.logo!)}" alt="${esc(name)}" style="max-height:48px;max-width:220px;display:block;margin:0 auto">`
    : `<div style="font-size:22px;font-weight:700;letter-spacing:-0.2px;color:${ink}">${esc(name)}</div>`;
  const font = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>`
    + `<body style="margin:0;padding:0;background:#f3f4f6;font-family:${font}">`
    + `<div style="display:none;max-height:0;overflow:hidden">${esc(preview)}</div>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:28px 12px"><tr><td align="center">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e5e7eb">`
    + `<tr><td style="background:${color};padding:26px 28px;text-align:center">${top}</td></tr>`
    + `<tr><td style="padding:32px 32px 8px">`
    + `<h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;color:#111827;font-weight:700">${esc(heading)}</h1>`
    + `<p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#374151">${esc(intro)}</p>`
    + `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background:${color}">`
    + `<a href="${esc(i.confirmationUrl)}" style="display:inline-block;padding:15px 30px;font-size:16px;font-weight:700;color:${ink};text-decoration:none;border-radius:10px">Set my password</a></td></tr></table>`
    + `<div style="margin:28px 0 0;padding:18px 20px;background:#f9fafb;border-radius:10px;border:1px solid #eef0f3">`
    + `<p style="margin:0 0 10px;font-size:13px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:#6b7280">What happens next</p>`
    + steps.map((s, n) => `<p style="margin:0 0 8px;font-size:15px;line-height:1.5;color:#374151"><span style="display:inline-block;width:22px;height:22px;line-height:22px;margin-right:10px;border-radius:11px;background:${color};color:${ink};font-size:12px;font-weight:700;text-align:center">${n + 1}</span>${esc(s)}</p>`).join("")
    + `</div>`
    + (signIn ? `<p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:#374151">After that, sign in any time at your <a href="${esc(signIn)}" style="color:${color === "#ffffff" ? "#111827" : color};font-weight:600">${esc(name)} sign-in page</a>. Bookmark it, or add it to your phone's home screen.</p>` : "")
    + `<p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#6b7280">Button not working? Copy this link into your browser:<br><a href="${esc(i.confirmationUrl)}" style="color:#6b7280;word-break:break-all">${esc(i.confirmationUrl)}</a></p>`
    + `<p style="margin:14px 0 28px;font-size:13px;line-height:1.6;color:#6b7280">${esc(expiry)}</p>`
    + `</td></tr>`
    + `<tr><td style="padding:18px 32px;border-top:1px solid #eef0f3;font-size:12px;line-height:1.6;color:#9ca3af;text-align:center">${esc(name)}<br>You're getting this because your email was added to ${esc(name)}'s team app. Not expecting it? You can ignore this email.</td></tr>`
    + `</table></td></tr></table></body></html>`;
  const text = [heading, "", intro, "", `Set your password: ${i.confirmationUrl}`, "", "What happens next:", ...steps.map((s, n) => `${n + 1}. ${s}`),
    ...(signIn ? ["", `Your ${name} sign-in page: ${signIn}`] : []), "", expiry, "", name].join("\n");
  return { subject, preview, html, text };
}
