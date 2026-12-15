import { useCallback, useEffect, useState } from "react";

/**
 * Sidebar dropdown state (Dec 15 2026): a group starts open when you're on one of its pages (or it's in `defaults`); your own
 * open/close clicks are remembered on this device. Navigating into a closed group opens it.
 */
export function useNavGroups(storageKey: string, activeGroup: string | null, defaults: string[] = []) {
  const [saved, setSaved] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || "{}"); } catch { return {}; }
  });
  const write = (next: Record<string, boolean>) => { setSaved(next); try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* storage off */ } };
  useEffect(() => {
    if (activeGroup && saved[activeGroup] === false) write({ ...saved, [activeGroup]: true });
  }, [activeGroup]); // eslint-disable-line react-hooks/exhaustive-deps
  const isOpen = useCallback((label: string) => saved[label] ?? (label === activeGroup || defaults.includes(label)), [saved, activeGroup, defaults.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (label: string) => write({ ...saved, [label]: !isOpen(label) });
  return { isOpen, toggle };
}
