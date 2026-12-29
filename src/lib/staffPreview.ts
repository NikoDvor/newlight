// Staff views (Dec 26 2026, Niko): an admin previews each NewLight staff member's default view from the "Admin Portal"
// switcher instead of logging in as someone. The preview changes only the layout and which pages open (the admin's own
// login and data stay in use). Kept per browser tab in sessionStorage; "Back to Admin" or the Admin Portal item ends it.
export interface StaffView { key: string; label: string; role: string; jobTitle: string; home: string; note: string }

export const STAFF_VIEWS: StaffView[] = [
  { key: "salesman", label: "Salesman", role: "marketing_staff", jobTitle: "Salesman", home: "/employee/generic", note: "Dashboard, Lead Organization, Dialer and the salesman's tools" },
  { key: "account-manager", label: "Account Manager", role: "marketing_staff", jobTitle: "Account Manager", home: "/employee/account-manager", note: "Client book and check-ins" },
  { key: "support", label: "Support", role: "support_staff", jobTitle: "Support", home: "/employee/support", note: "Support tickets and client help" },
];

const KEY = "nl-staff-preview";
export function getStaffPreview(): StaffView | null {
  try { const k = sessionStorage.getItem(KEY); return STAFF_VIEWS.find((v) => v.key === k) || null; } catch { return null; }
}
export function setStaffPreview(key: string | null) {
  try { if (key) sessionStorage.setItem(KEY, key); else sessionStorage.removeItem(KEY); } catch { /* storage off */ }
}
/** The role and job title the employee portal routes by: the previewed view for an admin, else the person's own. */
export function effectiveStaff(isAdmin: boolean, role: string | null | undefined, jobTitle: string | null | undefined, preview: StaffView | null) {
  return isAdmin && preview ? { role: preview.role, jobTitle: preview.jobTitle, previewing: true } : { role: role || null, jobTitle: jobTitle || null, previewing: false };
}
