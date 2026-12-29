// What the person's sidebar shows right now (each layout registers it), and commands to the tour overlay.
import { useSyncExternalStore } from "react";
import type { NavPage, Portal } from "./types";

type State = { portal: Portal | null; nav: NavPage[]; appName: string };
let state: State = { portal: null, nav: [], appName: "the app" };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function setGuideNav(portal: Portal, nav: NavPage[], appName: string) {
  const same = state.portal === portal && state.appName === appName && state.nav.length === nav.length && state.nav.every((p, i) => p.url === nav[i].url && p.title === nav[i].title && p.locked === nav[i].locked);
  if (same) return;
  state = { portal, nav, appName };
  emit();
}
export function useGuideNav(): State {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}
export const guideNav = () => state;

// Commands: start the full tour, or one page (optionally at a step).
export type TourCommand = { mode: "full"; resume?: boolean } | { mode: "page"; path: string; step?: number };
const cmdSubs = new Set<(c: TourCommand) => void>();
export function startTour(c: TourCommand) { cmdSubs.forEach((f) => f(c)); }
export function onTourCommand(f: (c: TourCommand) => void) { cmdSubs.add(f); return () => { cmdSubs.delete(f); }; }

/** Sidebar groups (AdminSidebar / EmployeeLayout shapes) → pages in sidebar order. */
export function navPagesFrom(groups: { label: string; ungrouped?: boolean; items: { title: string; url: string; description?: string; locked?: boolean }[] }[], topLabel = "Start here"): NavPage[] {
  return groups.flatMap((g) => g.items.map((i) => ({ title: i.title, url: i.url, description: i.description, locked: i.locked, chapter: g.ungrouped || !g.label || g.label === "Dashboard" ? topLabel : g.label })));
}
