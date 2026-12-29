// Dec 28 2026 (Niko): an icon beside every sidebar dropdown name, so the sidebar reads fuller. Matched by words in the
// group's name (NewLight admin, firm accounts and salespeople use different names); else the group's first page icon.
import { BarChart3, Briefcase, Building2, CalendarDays, GraduationCap, Megaphone, Send, Settings2, ShieldCheck, Target, Trophy, UserCircle, Users, type LucideIcon } from "lucide-react";

const RULES: [RegExp, LucideIcon][] = [
  [/lead|prospect/i, Target],
  [/outreach|text|linkedin/i, Send],
  [/meeting|calendar/i, CalendarDays],
  [/clos|result|stat|report/i, Trophy],
  [/sales|pipeline/i, BarChart3],
  [/client|firm|households?/i, Building2],
  [/team|staff|people/i, Users],
  [/training|rule|learn/i, GraduationCap],
  [/compliance/i, ShieldCheck],
  [/market|growth|ads/i, Megaphone],
  [/my account|account|profile/i, UserCircle],
  [/system|setting|admin/i, Settings2],
  [/service|operation/i, Briefcase],
];

export function groupIcon(label: string, fallback?: LucideIcon | null): LucideIcon {
  const hit = RULES.find(([re]) => re.test(label));
  return hit ? hit[1] : fallback || Briefcase;
}
