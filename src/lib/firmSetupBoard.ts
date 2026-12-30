// Done-for-you setup + firm alerts (Dec 26 2026, Niko: "everything done by the NewLight team or automatically").
// One pure function decides, per firm, what NewLight still has to set up (owner "newlight"), what runs by itself
// ("auto"), what only the firm can do by law ("firm"), and what's wrong right now (alerts). Fed by
// FirmSetupBoard (admin AI Growth Advisor → Today) and the firm's read-only Get Started. Tested in
// src/test/firmSetupBoard.test.ts. Manual items NewLight ticks are kept on the Form 4 draft (firm4.setup_done).

export type Owner = "newlight" | "firm" | "auto";
export interface SetupItem { k: string; title: string; owner: Owner; done: boolean; note?: string; to: string; manual?: boolean }
export interface FirmAlert { k: string; level: "red" | "amber"; text: string; to: string }

export interface FirmFacts {
  firmType: string; sells: boolean; now: Date;
  logo: boolean; teamTotal: number; teamInvited: number; teamSignedIn: number; teamNeverSignedIn: string[];
  sellers: number; sellerCalendars: number; sellerRooms: number;
  approvedWording: number; dncCheckedOn: string | null; leads: number;
  texting: string | null; inAppCalling: boolean; voiceNumbers: number;
  intakeSources: number; intakeReceiving: number; currentCrm: string; crmConnected: boolean; crmError: string | null;
  listings: number; disclosures: boolean; trainingItems: number;
  autopilotOn: boolean; sponsorFeedLoaded: boolean;
  emailDomain: string; sendingStatus: string | null; dnsBy: string; dnsItEmail: string;
  appDomain: string; lookNotesOpen: boolean;
  manualDone: Record<string, string>;
  // alerts
  approvalsWaitingOld: number; approvalsChanges: number; intakeReview: number; monitorOverdue: number; supportOpen: number;
  lastSignIn: string | null; dials7: number; leads7: number;
  // recruiter accounts (AdvizorPro daily pull); optional so older callers still type-check
  pullOn?: boolean; pullDayToday?: boolean; signals24h?: number; strong24h?: number; moved24h?: number;
}

const days = (a: string | null, now: Date) => (a ? (now.getTime() - new Date(a).getTime()) / 86400000 : Infinity);
const FIN = new Set(["ria", "advisor", "hybrid", "insurance"]);
const noCrm = (c: string) => !c.trim() || /^(none|no crm|spreadsheet|excel|n\/a)$/i.test(c.trim());

export function setupItems(f: FirmFacts): SetupItem[] {
  const m = (k: string) => !!f.manualDone[k];
  const items: SetupItem[] = [
    { k: "brand", title: "Logo, colors and app name", owner: "newlight", done: f.logo, to: "branding" },
    { k: "team", title: "Team logins sent", owner: "newlight", done: f.teamTotal > 0 && f.teamInvited >= f.teamTotal, note: `${f.teamInvited} of ${f.teamTotal} invited`, to: "positions" },
  ];
  if (f.sells) {
    items.push(
      { k: "calendars", title: "Each rep's calendar and booking link", owner: "newlight", done: f.sellers > 0 && f.sellerCalendars >= f.sellers, note: `${f.sellerCalendars} of ${f.sellers}`, to: "my/calendar" },
      { k: "rooms", title: "Each rep's meeting room link", owner: "newlight", done: f.sellers > 0 && f.sellerRooms >= f.sellers, note: `${f.sellerRooms} of ${f.sellers}`, to: "positions" },
      { k: "wording", title: "Reminder wording drafted (their compliance lead approves)", owner: "newlight", done: f.approvedWording > 0, note: f.approvedWording ? undefined : "Firm approves it", to: "compliance/library" },
      { k: "leads", title: "First leads loaded", owner: "newlight", done: f.leads > 0, to: "sales/lead-sourcing" },
      { k: "texting", title: "Texting registration", owner: "newlight", done: f.texting === "approved", note: f.texting === "submitted" ? "With the carriers" : f.texting === "requested" ? "Requested" : undefined, to: "compliance/contact-rules" },
    );
    if (FIN.has(f.firmType)) items.push({ k: "dnc", title: "Do Not Call registry check (monthly)", owner: "newlight", done: days(f.dncCheckedOn, f.now) <= 31, note: f.dncCheckedOn ? `Last ${f.dncCheckedOn}` : "Never", to: "compliance/contact-rules" });
    if (f.inAppCalling) items.push({ k: "calling", title: "In-app calling number bought and assigned", owner: "newlight", done: f.voiceNumbers > 0, to: "compliance/contact-rules" });
    if (f.autopilotOn) items.push({ k: "autopilot", title: "Pool autopilot feed on", owner: "newlight", done: f.sponsorFeedLoaded, to: "sales/lead-sourcing" });
    items.push({ k: "intake", title: "Lead links installed in their ads and vendors", owner: "newlight", done: f.intakeReceiving > 0 || m("intake"), note: f.intakeSources ? `${f.intakeSources} link(s), ${f.intakeReceiving} receiving` : undefined, to: "my/get-leads", manual: true });
  }
  if (!noCrm(f.currentCrm)) items.push({ k: "crm", title: `CRM connected (${f.currentCrm})`, owner: "newlight", done: f.crmConnected, note: /wealthbox/i.test(f.currentCrm) && !f.crmConnected ? "Their token, pasted with them on a call" : undefined, to: "clients/crm" });
  items.push(
    { k: "listings", title: "Google Business and LinkedIn pages", owner: "newlight", done: f.listings > 0, to: "get-found/google-business" },
    { k: "disclosures", title: "Disclosures filled in", owner: "newlight", done: f.disclosures, to: "compliance/disclosures" },
    { k: "signoffs", title: "Training and yearly sign-offs set", owner: "newlight", done: f.trainingItems > 0, to: "training" },
  );
  if (f.emailDomain.trim()) items.push({ k: "email_domain", title: `Their email address (${f.emailDomain.trim()})`, owner: "newlight", done: f.sendingStatus === "verified",
    note: f.dnsBy === "their_it" ? `Records go to ${f.dnsItEmail || "their IT person"}` : f.dnsBy === "newlight" ? "NewLight adds the records" : "Pick who adds the records in Form 4", to: "compliance/contact-rules" });
  if (f.appDomain.trim()) items.push({ k: "app_domain", title: `Their app address (${f.appDomain.trim()}) added in Lovable → Domains`, owner: "newlight", done: m("app_domain"), manual: true,
    note: f.dnsBy === "their_it" ? `Records go to ${f.dnsItEmail || "their IT person"}` : undefined, to: "branding" });
  if (f.lookNotesOpen) items.push({ k: "look", title: "App look notes applied", owner: "newlight", done: false, to: "branding" });
  return items;
}

export function firmAlerts(f: FirmFacts): FirmAlert[] {
  const a: FirmAlert[] = [];
  if (f.crmError) a.push({ k: "crm", level: "red", text: `CRM sync failing: ${f.crmError}`.slice(0, 140), to: "clients/crm" });
  if (f.supportOpen) a.push({ k: "support", level: "red", text: `${f.supportOpen} open help request${f.supportOpen > 1 ? "s" : ""}`, to: "" });
  if (f.approvalsWaitingOld) a.push({ k: "approvals", level: "amber", text: `${f.approvalsWaitingOld} marketing item${f.approvalsWaitingOld > 1 ? "s" : ""} waiting over 2 days for their approval`, to: "compliance/approvals" });
  if (f.approvalsChanges) a.push({ k: "changes", level: "amber", text: `${f.approvalsChanges} item${f.approvalsChanges > 1 ? "s" : ""} sent back for changes`, to: "compliance/approvals" });
  if (f.intakeReview) a.push({ k: "intake", level: "amber", text: `${f.intakeReview} incoming lead${f.intakeReview > 1 ? "s" : ""} waiting for review`, to: "my/get-leads" });
  if (f.monitorOverdue) a.push({ k: "monitor", level: "amber", text: `${f.monitorOverdue} client task${f.monitorOverdue > 1 ? "s" : ""} overdue`, to: "clients/health" });
  if (f.teamNeverSignedIn.length) a.push({ k: "logins", level: "amber", text: `Never signed in: ${f.teamNeverSignedIn.slice(0, 3).join(", ")}${f.teamNeverSignedIn.length > 3 ? ` +${f.teamNeverSignedIn.length - 3}` : ""}`, to: "positions" });
  if (f.sells && f.teamSignedIn > 0 && days(f.lastSignIn, f.now) > 7) a.push({ k: "quiet", level: "amber", text: "No one has signed in for a week", to: "" });
  if (f.sells && f.leads > 0 && f.dials7 === 0 && days(f.lastSignIn, f.now) <= 7) a.push({ k: "nodials", level: "amber", text: "No calls logged this week", to: "my/dialer" });
  if (f.firmType === "recruiter" && f.pullOn) {
    // The pull runs in the morning; only call it missing after noon so a slow morning isn't an alert.
    if (f.pullDayToday && !f.signals24h && f.now.getHours() >= 12) a.push({ k: "pull", level: "red", text: "AdvizorPro pull brought nothing today", to: "my/get-leads" });
    if (f.strong24h) a.push({ k: "strong", level: "amber", text: `${f.strong24h} strong signal lead${f.strong24h > 1 ? "s" : ""} (tier A) today`, to: "my/get-leads" });
    if (f.moved24h) a.push({ k: "moved", level: "amber", text: `${f.moved24h} candidate${f.moved24h > 1 ? "s" : ""} moved firms`, to: "my/get-leads" });
  }
  return a;
}

/** Is today one of the account's dialing days? firm_recruiter_settings.dialing_days is numbers (0 = Sun … 6 = Sat, the
 *  app's format); day names ("mon") are accepted too. Empty = Mon–Fri. Dec 30 2026: numbers used to crash the
 *  AI Growth Advisor ("f.toLowerCase is not a function"). */
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export function isPullDay(days: (string | number)[] | null | undefined, now: Date, tz = "America/Los_Angeles") {
  let dow: string;
  try { dow = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz }).format(now).toLowerCase(); } catch { dow = DOW[now.getDay()]; }
  const name = (d: string | number) => typeof d === "number" ? DOW[((d % 7) + 7) % 7] : String(d ?? "").toLowerCase().slice(0, 3);
  const list = Array.isArray(days) && days.length ? days.map(name) : ["mon", "tue", "wed", "thu", "fri"];
  return list.includes(dow.slice(0, 3));
}

export const setupProgress = (items: SetupItem[]) => {
  const mine = items.filter((i) => i.owner === "newlight");
  return { done: mine.filter((i) => i.done).length, total: mine.length };
};
