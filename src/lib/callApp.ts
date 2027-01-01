// Dec 31 2026 (Niko: Mike calls through RingCentral — "us", we set it up): which app a phone number opens in.
// "phone" = the device's default (tel:). "ringcentral" = the RingCentral app: rcapp://r/call on a computer (desktop app),
// rcmobile://call on a phone (mobile app). Numbers go in E.164 (+1XXXXXXXXXX for US numbers).
export type CallApp = "phone" | "ringcentral";
export const CALL_APPS: { k: CallApp; l: string; help: string }[] = [
  { k: "phone", l: "Phone's default app", help: "Phone numbers open whatever app the computer or phone uses for calls." },
  { k: "ringcentral", l: "RingCentral", help: "Phone numbers open the RingCentral app and start the call from your RingCentral number. The RingCentral app must be installed and signed in." },
];

/** +1XXXXXXXXXX for a 10-digit US number, +<digits> otherwise; null if there's no number. */
export function e164(raw: string): string | null {
  const d = String(raw || "").replace(/[^\d]/g, "");
  if (!d) return null;
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return `+${d}`;
}

/** The link a tel: link becomes for the chosen app. */
export function callHref(tel: string, app: CallApp, mobile: boolean): string {
  const num = e164(decodeURIComponent(tel.replace(/^tel:/i, "")).split(/[;,?]/)[0]);
  if (!num || app !== "ringcentral") return tel;
  // Dec 31 2026: rcmobile:// belonged to the retired "RingCentral Phone" app; today's RingCentral app (phone and
  // desktop) registers rcapp://, so both use it. If it doesn't open, the dial guard offers the phone's own app.
  void mobile;
  return `rcapp://r/call?number=${encodeURIComponent(num)}`;
}

export const isMobileUA = (ua: string) => /iphone|ipad|ipod|android/i.test(ua);

// Dec 31 2026 (Niko: "a toggle for dialing with RingCentral or iPhone that you click"): each device remembers its own
// choice. A device that never picked uses the firm's setting on a computer and the phone's own app on a phone, so an
// iPhone without RingCentral never gets Safari's "address is invalid".
const DEVICE_KEY = "nl-call-app";
export function deviceCallApp(): CallApp | null {
  try { const v = localStorage.getItem(DEVICE_KEY); return v === "phone" || v === "ringcentral" ? v : null; } catch { return null; }
}
export function setDeviceCallApp(app: CallApp) { try { localStorage.setItem(DEVICE_KEY, app); } catch { /* private mode */ } }
/** What this device uses: its own pick, else the firm's setting on a computer, else the phone's app on a phone. */
export function effectiveCallApp(firm: CallApp, device: CallApp | null, mobile: boolean): CallApp {
  return device || (mobile ? "phone" : firm);
}
