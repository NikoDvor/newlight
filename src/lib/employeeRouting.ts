export type EmployeeExperience = "bdr" | "sdr" | "account-manager" | "support" | "generic";

export function getEmployeeExperience(userRole?: string | null, jobTitle?: string | null): EmployeeExperience | null {
  const role = (userRole || "").toLowerCase();
  const title = (jobTitle || "").toLowerCase();

  if (role === "support_staff") return "support";
  if (role !== "marketing_staff") return null;
  // Dec 10 2026: one salesman role — every salesman (any job title) gets the same dashboard.
  if (title.includes("account manager")) return "account-manager";
  return "generic";
}

export function getEmployeeRoute(userRole?: string | null, jobTitle?: string | null) {
  const experience = getEmployeeExperience(userRole, jobTitle);
  if (!experience) return null;
  return `/employee/${experience}`;
}

export function getRoleBadge(jobTitle?: string | null) {
  const experience = getEmployeeExperience("marketing_staff", jobTitle);
  if (experience === "bdr") return "Salesman";
  if (experience === "sdr") return "Salesman";
  if (experience === "account-manager") return "Account Manager";
  if (experience === "generic") return "Salesman";
  return "Employee";
}
