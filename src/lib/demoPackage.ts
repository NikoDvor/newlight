/**
 * Demo package (Dec 18 2026, Niko): salesmen always show the Enterprise UI. Picking Growth or Command Center in the
 * Calculator or the Demo locks the modules that package doesn't include: they stay visible, faded, with a lock.
 * The pick is shared by the Calculator and the Demo for the browser tab (sessionStorage). Pure helpers tested in
 * src/test/demoPackage.test.ts.
 */
import type { PackageKey } from "@/lib/packages";
import type { StepRule } from "@/lib/firmModules";

export const DEMO_PKG_KEY = "nl-demo-pkg";
export const DEMO_PKGS: { k: PackageKey; l: string; steps: number[] }[] = [
  { k: "enterprise", l: "Enterprise", steps: [1, 2, 3] },
  { k: "growth", l: "Growth", steps: [1, 2] },
  { k: "command_center", l: "Command Center", steps: [3] },
];
export const pkgSteps = (k: PackageKey) => DEMO_PKGS.find((p) => p.k === k)?.steps ?? [1, 2, 3];
export const pkgLabelOf = (k: PackageKey) => DEMO_PKGS.find((p) => p.k === k)?.l ?? "Enterprise";

export function getDemoPkg(): PackageKey {
  try { const v = sessionStorage.getItem(DEMO_PKG_KEY); if (v === "growth" || v === "command_center" || v === "enterprise") return v; } catch { /* storage off */ }
  return "enterprise";
}
export function setDemoPkg(k: PackageKey) {
  try { sessionStorage.setItem(DEMO_PKG_KEY, k); } catch { /* storage off */ }
  try { window.dispatchEvent(new CustomEvent("nl-demo-pkg", { detail: k })); } catch { /* no window */ }
}

/** Is a module with this step rule locked under the demo package? */
export function demoLocked(rule: StepRule, pkg: PackageKey): boolean {
  const steps = pkgSteps(pkg);
  if (rule === "all") return false;
  if (rule === "enterprise") return pkg !== "enterprise";
  return !rule.some((s) => steps.includes(s));
}
/** Which package unlocks it (for the lock's label). */
export function unlockedBy(rule: StepRule): string {
  if (rule === "enterprise") return "Enterprise";
  if (rule === "all") return "every package";
  const has1or2 = rule.some((s) => s === 1 || s === 2), has3 = rule.includes(3);
  return has1or2 && has3 ? "Growth, Command Center and Enterprise" : has3 ? "Command Center and Enterprise" : "Growth and Enterprise";
}
