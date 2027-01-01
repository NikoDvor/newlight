// White label (Dec 26 2026, Niko: NewLight's name disappears for every firm). A firm's people see the firm's name,
// logo and colors on their login page (/login/<workspace slug> or the firm's own app domain), inside the app, in the
// browser tab, on the installed app icon and on reports. Read before sign-in through get_public_firm_login
// (migration 0101); after sign-in from client_branding. The last firm brand is remembered on the device so the
// installed app and the sign-in pages open in the firm's look. Pure helpers tested in src/test/firmBrand.test.ts.

export interface FirmBrand {
  firm_id: string; slug: string | null; name: string; logo: string | null; icon: string | null;
  color: string | null; accent: string | null; login_text: string | null; app_name: string | null; domain: string | null;
}
const KEY = "nl_firm_brand";

const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
export const safeHex = (c: string | null | undefined, fallback = "#2563eb") => (c && HEX.test(c.trim()) ? c.trim() : fallback);
const httpsUrl = (u: string | null | undefined) => (u && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : null);

/** Cleans what the server returns: only https images and hex colors get through. */
export function cleanBrand(b: any): FirmBrand | null {
  if (!b || typeof b !== "object" || !b.firm_id) return null;
  return {
    firm_id: String(b.firm_id), slug: b.slug ? String(b.slug) : null, name: String(b.name || b.firm_name || "Your firm").slice(0, 120),
    logo: httpsUrl(b.logo), icon: httpsUrl(b.icon) || httpsUrl(b.logo), color: b.color && HEX.test(b.color) ? b.color : null,
    accent: b.accent && HEX.test(b.accent) ? b.accent : null, login_text: b.login_text ? String(b.login_text).slice(0, 300) : null,
    app_name: b.app_name ? String(b.app_name).slice(0, 40) : null, domain: b.domain ? String(b.domain) : null,
  };
}

/** The name on the installed app and the browser tab. */
const clip = (s: string, n: number) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n + 1).replace(/\s+\S*$/, "");
  return (cut.length && cut.length <= n ? cut : s.slice(0, n)).replace(/[\s·\-–(]+$/, "");
};
export const appName = (b: Pick<FirmBrand, "app_name" | "name">) => clip(b.app_name || b.name, 40);
/** Where the firm's people sign in. */
export const loginPath = (b: Pick<FirmBrand, "slug" | "firm_id">) => `/login/${encodeURIComponent(b.slug || b.firm_id)}`;

/** The web-app manifest for the firm's installed app (home screen / desktop). */
export function firmManifest(b: FirmBrand, origin: string) {
  const icon = b.icon || b.logo;
  return {
    name: appName(b), short_name: appName(b).slice(0, 12), start_url: `${origin}${loginPath(b)}`, scope: `${origin}/`,
    display: "standalone", background_color: "#0b1220", theme_color: safeHex(b.color),
    icons: icon ? [{ src: icon, sizes: "192x192", purpose: "any" }, { src: icon, sizes: "512x512", purpose: "any" }] : [],
  };
}

export function rememberBrand(b: FirmBrand | null) {
  try { if (b) localStorage.setItem(KEY, JSON.stringify(b)); else localStorage.removeItem(KEY); } catch { /* storage off */ }
}
export function rememberedBrand(): FirmBrand | null {
  try { return cleanBrand(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return null; }
}

/** Puts the firm's name, icon and color on the browser tab and the installable app. */
let shown: FirmBrand | null = null;
/** The brand on screen now (reports and exports use its logo). */
export const currentBrand = () => shown;
export function applyBrand(b: FirmBrand | null) {
  shown = b;
  if (typeof document === "undefined" || !b) return;
  document.title = appName(b);
  const set = (sel: string, make: () => HTMLElement, attr: string, val: string) => {
    let el = document.head.querySelector(sel) as HTMLElement | null;
    if (!el) { el = make(); document.head.appendChild(el); }
    el.setAttribute(attr, val);
  };
  const link = (rel: string) => () => { const l = document.createElement("link"); l.rel = rel; return l; };
  const meta = (name: string) => () => { const m = document.createElement("meta"); m.setAttribute("name", name); return m; };
  if (b.icon) {
    set('link[rel="icon"]', link("icon"), "href", b.icon);
    set('link[rel="apple-touch-icon"]', link("apple-touch-icon"), "href", b.icon);
  }
  set('meta[name="theme-color"]', meta("theme-color"), "content", safeHex(b.color));
  set('meta[name="apple-mobile-web-app-title"]', meta("apple-mobile-web-app-title"), "content", appName(b));
  try {
    const url = URL.createObjectURL(new Blob([JSON.stringify(firmManifest(b, window.location.origin))], { type: "application/manifest+json" }));
    set('link[rel="manifest"]', link("manifest"), "href", url);
  } catch { /* old browser */ }
}

/** On-screen words in a firm account: NewLight's name never shows (Dec 26 2026). NewLight's work reads as
 *  "your marketing team"; product words drop the name ("NewLight AI" → "AI"). Used by watchFirmWords. */
export function whiteLabel(text: string): string {
  if (!/NewLight/i.test(text)) return text;
  const team = (m: string, off: number, s: string) => {
    const before = s.slice(0, off).trimEnd();
    return before === "" || /[.!?:·—(]$/.test(before) ? "Your marketing team" : "your marketing team";
  };
  return text
    .replace(/\s*[·|–-]?\s*Powered by NewLight\b/gi, "")
    .replace(/\bby NewLight\b/gi, "")
    .replace(/\bNewLight Command Center\b/g, "Command Center")
    .replace(/\bNewLight (AI|Insights|Dialer|App|app|Vault|Hero)\b/g, "$1")
    .replace(/\(NewLight staff\)/g, "(support team)")
    .replace(/\bNewLight staff\b/g, "the support team")
    .replace(/\bNewLight service team\b/g, "service team")
    .replace(/\bNewLight channels\b/g, "our marketing channels")
    // Dec 28 2026: "traced to a NewLight channel" read "a your marketing team channel".
    .replace(/\ba NewLight channel\b/g, "a channel your marketing team runs")
    // Jan 1 2027: "entered by the NewLight team" read "the your marketing team team".
    .replace(/\bthe NewLight team\b/g, "your marketing team")
    .replace(/\bThe NewLight team\b/g, "Your marketing team")
    .replace(/\bNewLight's\b/g, (m, off, s) => `${team(m, off, s)}'s`)
    .replace(/\bNEWLIGHT\b/g, "")
    .replace(/\bNewLight\b/g, team)
    .replace(/\s{2,}/g, " ");
}

/** Back to the app's own tab title, icon and manifest (leaving a firm account). */
let original: { title: string; icon: string | null; manifest: string | null } | null = null;
if (typeof document !== "undefined") {
  original = { title: document.title, icon: document.head.querySelector('link[rel="icon"]')?.getAttribute("href") || null,
    manifest: document.head.querySelector('link[rel="manifest"]')?.getAttribute("href") || null };
}
export function resetBrand() {
  if (typeof document === "undefined" || !original) return;
  shown = null;
  const kept = rememberedBrand();
  if (kept) { applyBrand(kept); return; } // a firm person's device stays in the firm's look
  document.title = original.title;
  if (original.icon) document.head.querySelector('link[rel="icon"]')?.setAttribute("href", original.icon);
  if (original.manifest) document.head.querySelector('link[rel="manifest"]')?.setAttribute("href", original.manifest);
  document.head.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", "NewLight");
}

/** A firm's own app address: a real host name, never one of NewLight's. */
export const appDomainOk = (d: string) => /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d) && !/newlight/i.test(d);

/** Dec 28 2026 (Niko): which "Get the app" help the firm's landing page shows on this device. */
export type InstallMode = "hidden" | "button" | "ios" | "other";
export function installMode(d: { installed: boolean; canInstall: boolean; ios: boolean; inApp?: boolean }): InstallMode {
  if (d.installed) return "hidden";
  if (d.canInstall) return "button";
  if (d.ios) return "ios";
  return "other";
}
/** The one link a firm sends its team: sign-in + get-the-app page. Own domain when set, else /login/<slug>. */
export function teamAppLink(b: Pick<FirmBrand, "slug" | "firm_id" | "domain">, origin: string): string {
  return b.domain && appDomainOk(b.domain) ? `https://${b.domain}` : `${origin}${loginPath(b)}`;
}
