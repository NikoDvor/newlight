// "Start dialing" guide (Dec 29 2026, Niko): the steps between a firm and its first call, with who does each.
// Pure, so it is tested in src/test/dialReady.test.ts. Shown by src/components/employee/FirmDialReady.tsx.

export interface DialFacts {
  numberReady: boolean; callerId?: string | null;
  registryOn?: string | null;          // dialer_settings.caller_registry_on (YYYY-MM-DD), set by NewLight staff
  dncOk: boolean; leads: number; wording: number;
  a2p?: string | null; texts: boolean;  // texts = the firm plans to text (shown as optional when false)
  firmType?: string | null;            // ria | advisor | hybrid | insurance | recruiter: tailors the wording
}
export interface DialStep { k: string; title: string; why: string; done: boolean; who: "NewLight" | "You"; optional?: boolean; to?: string }

export function dncOk(checkedOn: string | null | undefined, businessesOnly: boolean | null | undefined, now = Date.now()): boolean {
  if (businessesOnly) return true;
  if (!checkedOn) return false;
  return (now - new Date(`${checkedOn}T12:00:00Z`).getTime()) / 86_400_000 <= 31;
}

/** Per account type: what the leads and texting steps must add (rules already enforced by the Dialer). */
const LEAD_NOTE: Record<string, string> = {
  insurance: " Medicare: call only people who asked to hear from you; the Dialer blocks the rest.",
  recruiter: " Candidates' personal cell numbers follow the same Do Not Call rules as anyone else.",
};
const TEXT_NOTE: Record<string, string> = {
  advisor: " Your CCO also approves texting and every text is archived.",
  hybrid: " Your CCO also approves texting and every text is archived.",
  insurance: " Medicare: text only people who asked.",
};

export function dialSteps(f: DialFacts): DialStep[] {
  const a2p = (f.a2p || "").toLowerCase();
  return [
    {
      k: "number", who: "NewLight", done: f.numberReady, title: "Your firm's calling number",
      why: f.numberReady
        ? `Calls go out from ${f.callerId || "your firm's number"}, right inside the app.`
        : "Your marketing team buys a local number for your firm (about $1.15 a month) and connects it here. Until then, Call now opens the phone app on your device, so calls show your own number.",
    },
    {
      k: "registry", who: "NewLight", done: !!f.registryOn, title: "Number registered so it isn't marked \"Spam Likely\"",
      why: f.registryOn
        ? `Registered on ${f.registryOn} with the free caller registry AT&T, T-Mobile and Verizon use.`
        : "Your marketing team registers your number with the free caller registry AT&T, T-Mobile and Verizon use. It takes about a week; you can call in the meantime.",
    },
    {
      k: "dnc", who: "NewLight", done: f.dncOk, title: "Do Not Call check", to: "/firm/compliance/contact-rules",
      why: f.dncOk ? "Checked this month. The Dialer blocks any number on the list." : "Your marketing team checks your leads against the national Do Not Call list every month. The Dialer blocks listed numbers.",
    },
    {
      k: "leads", who: "You", done: f.leads > 0, title: "Leads to call", to: "/firm/my/get-leads",
      why: (f.leads > 0 ? `${f.leads.toLocaleString("en-US")} leads ready.` : "Click Get Leads in your sidebar to claim leads, or ask your marketing team to import your own list.") + LEAD_NOTE[f.firmType || ""],
    },
    {
      k: "wording", who: "You", done: f.wording > 0, title: "Approve the reminder wording", to: "/firm/compliance/library",
      why: f.wording > 0 ? "Approved. Meeting confirmations and reminders use it." : `Your ${f.firmType === "recruiter" ? "compliance / HR lead" : "compliance lead"} approves the confirmation and reminder messages once, in Compliance → Pre-approved Library.`,
    },
    {
      k: "texting", who: "NewLight", done: a2p === "approved", optional: !f.texts, title: "Texting registration (only if you'll text leads)", to: "/firm/compliance/contact-rules",
      why: a2p === "approved" ? "Approved. You can text from the app."
        : a2p === "submitted" ? "Submitted. Carriers usually take one to three weeks."
        : "Carriers require it before business texting. Your marketing team files it; it takes one to three weeks. Calling doesn't wait on it." + TEXT_NOTE[f.firmType || ""],
    },
  ];
}

/** Ready to dial = the steps calling actually needs (texting is separate). */
export const canStartDialing = (s: DialStep[]) => s.filter((x) => ["dnc", "leads"].includes(x.k)).every((x) => x.done);
