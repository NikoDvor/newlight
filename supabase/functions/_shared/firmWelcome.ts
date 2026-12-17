// The "you're live" email a firm owner gets once Activation Meeting (4) activates their account (Dec 16 2026).
// Pure: builds the subject, text and HTML. Sent once per firm by supabase/functions/firm-welcome.
// Tested in src/test/firmWelcome.test.ts.

export interface FirmWelcomeInput {
  firmName: string;
  ownerName?: string | null;
  bookingUrl?: string | null;
  appUrl: string;
  checklist: string[];
}

const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const MAX_CHECKLIST = 10;

export function firmWelcome(i: FirmWelcomeInput): { subject: string; text: string; html: string } {
  const first = (i.ownerName || "").trim().split(/\s+/)[0] || "there";
  const items = i.checklist.map((x) => x.trim()).filter(Boolean);
  const shown = items.slice(0, MAX_CHECKLIST);
  const more = items.length - shown.length;
  const subject = `${i.firmName} is live on NewLight`;

  const text = [
    `Hi ${first},`,
    ``,
    `${i.firmName}'s NewLight account is set up and ready.`,
    ``,
    `1. Sign in: a separate email from us has your sign-in link. Then open ${i.appUrl}`,
    i.bookingUrl ? `2. Your booking link: ${i.bookingUrl}. Share it so people can book time with you.` : `2. Your booking link is set up after you sign in, under Calendars.`,
    shown.length ? `3. What we still need from you:` : `3. Nothing else is needed from you right now.`,
    ...shown.map((x) => `   - ${x}`),
    more > 0 ? `   - and ${more} more, listed in your account` : ``,
    ``,
    `Questions? Reply to this email or use Help inside the app.`,
    ``,
    `The NewLight Team`,
  ].filter((l, n, a) => !(l === "" && a[n - 1] === "")).join("\n");

  const li = (x: string) => `<li style="margin:0 0 4px;">${esc(x)}</li>`;
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h1 style="font-size:22px;font-weight:700;margin:0 0 16px;">${esc(i.firmName)} is live</h1>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">Hi ${esc(first)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">${esc(i.firmName)}'s NewLight account is set up and ready.</p>
    <ol style="font-size:14px;line-height:1.7;margin:0 0 20px;padding-left:20px;">
      <li style="margin:0 0 8px;"><b>Sign in.</b> A separate email from us has your sign-in link. After that, open <a href="${esc(i.appUrl)}">${esc(i.appUrl)}</a>.</li>
      <li style="margin:0 0 8px;"><b>Your booking link.</b> ${i.bookingUrl ? `<a href="${esc(i.bookingUrl)}">${esc(i.bookingUrl)}</a>. Share it so people can book time with you.` : "It's set up after you sign in, under Calendars."}</li>
      <li style="margin:0 0 8px;"><b>${shown.length ? "What we still need from you:" : "Nothing else is needed from you right now."}</b>
        ${shown.length ? `<ul style="margin:6px 0 0;padding-left:18px;color:#374151;">${shown.map(li).join("")}${more > 0 ? li(`and ${more} more, listed in your account`) : ""}</ul>` : ""}
      </li>
    </ol>
    <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0;">Questions? Reply to this email or use Help inside the app.<br>The NewLight Team</p>
  </div>
</body></html>`;
  return { subject, text, html };
}

// Dec 17 2026: the salesman who booked the firm hears that it's live (their demo became the real account).
export function repGoLive(i: { repName?: string | null; firmName: string; packageLabel?: string | null; appUrl: string }): { subject: string; text: string; html: string } {
  const first = (i.repName || "").trim().split(/\s+/)[0] || "there";
  const subject = `${i.firmName} is live`;
  const pkg = i.packageLabel ? ` on ${i.packageLabel}` : "";
  const text = [
    `Hi ${first},`,
    ``,
    `${i.firmName} finished their activation meeting and is now live${pkg}. The demo account you showed them is now their real account: the sample clients are gone and their team is being invited.`,
    ``,
    `It's no longer in your Showcase demos. Your commission follows the payment schedule set by NewLight.`,
    ``,
    `Nice work.`,
    `The NewLight Team`,
  ].join("\n");
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <h1 style="font-size:22px;font-weight:700;margin:0 0 16px;">${esc(i.firmName)} is live</h1>
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px;">Hi ${esc(first)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px;">${esc(i.firmName)} finished their activation meeting and is now live${esc(pkg)}. The demo account you showed them is now their real account: the sample clients are gone and their team is being invited.</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px;">It's no longer in your Showcase demos. Your commission follows the payment schedule set by NewLight.</p>
    <p style="font-size:13px;line-height:1.6;color:#6b7280;margin:0;">Nice work.<br>The NewLight Team</p>
  </div>
</body></html>`;
  return { subject, text, html };
}
