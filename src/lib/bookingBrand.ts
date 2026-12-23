// White-label booking page (Dec 23 2026, Niko): "Squarely Financial · Michael Gardia's calendar" in the firm's colors.
export interface BookingBrand { firm_name: string | null; owner_name: string | null; title: string | null; subtitle: string | null; logo: string | null; favicon: string | null; color: string | null; accent: string | null; headshot: string | null; credentials: string | null; bullets: string | null; confirmation: string | null }

const possessive = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
/** The page's heading and browser-tab title. */
export function bookingPageTitle(firm: string | null | undefined, owner: string | null | undefined): string {
  const f = (firm || "").trim(), o = (owner || "").trim();
  if (f && o) return `${f} · ${possessive(o)} calendar`;
  if (o) return `${possessive(o)} calendar`;
  return f ? `${f} · Book a time` : "Book a time";
}
/** Only plain colors reach a style attribute (#hex, rgb()/hsl()). */
export function safeColor(c: string | null | undefined): string | null {
  const v = String(c || "").trim();
  return /^#[0-9a-f]{3,8}$/i.test(v) || /^(rgb|hsl)a?\([\d\s.,%]+\)$/i.test(v) ? v : null;
}
