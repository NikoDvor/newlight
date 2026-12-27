// NewLight salesman sidebar (Dec 26 2026, Niko): three pages always visible, then dropdowns of related pages.
// A dropdown never holds a single page (two at the very least, ideally three or more).
export interface SalesNavItem { title: string; url: string }
export interface SalesNavGroup { label: string; items: SalesNavItem[] }

export const SALES_TOP: SalesNavItem[] = [
  { title: "Dashboard", url: "/employee" },
  { title: "Lead Organization", url: "/employee/lead-organization" },
  { title: "Dialer", url: "/employee/dialer" },
];

export const SALES_GROUPS: SalesNavGroup[] = [
  { label: "Leads & Outreach", items: [
    { title: "My Leads", url: "/employee/leads" },
    { title: "Lead Sourcing", url: "/employee/lead-sourcing" },
    { title: "Text & LinkedIn", url: "/employee/outreach" },
    { title: "Post Library", url: "/employee/posts" },
  ] },
  { label: "Meetings", items: [
    { title: "My Calendar", url: "/employee/calendar" },
    { title: "Demo", url: "/employee/demo" },
    { title: "My Recordings", url: "/employee/recordings" },
  ] },
  { label: "Closing & Results", items: [
    { title: "Forms (1–3)", url: "/employee/forms-wizard" },
    { title: "Calculator", url: "/employee/calculator" },
    { title: "My Stats", url: "/employee/my-stats" },
  ] },
  { label: "My Account", items: [
    { title: "My To-do List", url: "/employee/todos" },
    { title: "Training Center", url: "/employee/training" },
    { title: "My Paperwork & Pay", url: "/employee/paperwork" },
    { title: "My Profile", url: "/employee/profile" },
  ] },
];

/** Which group a page sits in (for search labels). */
export const salesGroupOf = (url: string) => SALES_GROUPS.find((g) => g.items.some((i) => url === i.url || url.startsWith(i.url + "/")))?.label || "Salesman Portal";

/** Account Managers and Support don't sell: a short list of their own pages, no dropdowns. */
export const OTHER_STAFF_TOP = (home: string): SalesNavItem[] => [
  { title: "Dashboard", url: home },
  { title: "My Calendar", url: "/employee/calendar" },
  { title: "My To-do List", url: "/employee/todos" },
  { title: "Training Center", url: "/employee/training" },
  { title: "My Profile", url: "/employee/profile" },
];
/** The sidebar for a staff experience (bdr / sdr / generic = salesman). */
export function staffNav(experience: string | null, home: string): { top: SalesNavItem[]; groups: SalesNavGroup[] } {
  return experience === "account-manager" || experience === "support" ? { top: OTHER_STAFF_TOP(home), groups: [] } : { top: SALES_TOP, groups: SALES_GROUPS };
}
