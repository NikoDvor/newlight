// Dec 28 2026 (Niko): branding requests from a firm — from Form 4 (notes on the draft) or later from Settings →
// Branding (a support_requests row, kind 'request', message tagged "[Brand request · <type>]"). NewLight applies them
// by hand; they show on the staff "App look notes" list until marked done and go out in the ops email.
export const BRAND_REQUEST_TYPES = [
  { key: "landing", label: "Sign-in & landing page", hint: "Welcome headline, short line under it, background style or photo" },
  { key: "look", label: "App look", hint: "Colors, sidebar, buttons, fonts, light or dark" },
  { key: "identity", label: "App name, logo or icon", hint: "A new logo, a different app name on phones, a new icon" },
  { key: "domain", label: "Our own app address", hint: "e.g. app.yourfirm.com — we'll send the DNS step for your web person" },
  { key: "other", label: "Something else", hint: "Anything else about how your app looks" },
] as const;
export type BrandRequestKey = (typeof BRAND_REQUEST_TYPES)[number]["key"];

const TAG = "[Brand request · ";
export function brandRequestMessage(key: BrandRequestKey, text: string): string {
  const t = BRAND_REQUEST_TYPES.find((x) => x.key === key) || BRAND_REQUEST_TYPES[4];
  return `${TAG}${t.label}] ${text.trim()}`.slice(0, 5000);
}
export function parseBrandRequest(message: string | null | undefined): { label: string; text: string } | null {
  const m = String(message || "").match(/^\[Brand request · ([^\]]+)\]\s*([\s\S]*)$/);
  return m ? { label: m[1], text: m[2].trim() } : null;
}
export const BRAND_REQUEST_PREFIX = TAG;

/** Form 4's brand notes, by type. Empty ones are left out. */
export function form4BrandNotes(f: { look_notes?: string; landing_notes?: string; other_brand_notes?: string } | null | undefined) {
  if (!f) return [];
  return [
    { label: "Sign-in & landing page", text: String(f.landing_notes || "").trim() },
    { label: "App look", text: String(f.look_notes || "").trim() },
    { label: "Something else", text: String(f.other_brand_notes || "").trim() },
  ].filter((n) => n.text);
}
