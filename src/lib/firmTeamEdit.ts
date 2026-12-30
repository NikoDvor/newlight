// Team & Access editing (Dec 26 2026, Niko: firms customise and edit access and team layouts; NewLight sees and keeps
// everything · migration 0103). Pure; tested in src/test/firmTeamEdit.test.ts. Access itself is decided in
// src/lib/firmModules.ts (positionAccess / firmNav); this file builds the editor rows and the history timeline.
import { ALL_ACCESS, builtinAccess, builtinPositions, firmNav, type CustomPosition, type FirmModule } from "@/lib/firmModules";
import type { FirmTypeKey } from "@/lib/subAccountPlan";

/** The package's pages, grouped as in the sidebar, without the personal sales tools (those follow "works own leads"). */
export function editorGroups(firmType: FirmTypeKey, steps: number[]): { label: string; modules: FirmModule[] }[] {
  return firmNav(firmType, steps).map((g) => ({ label: g.label, modules: g.modules.filter((m) => !m.salesOnly) })).filter((g) => g.modules.length);
}

/** The editable copy of a position: the firm's own row, else one made from the built-in access. */
export function positionRow(name: string, custom: CustomPosition[], allKeys: string[]): Required<Pick<CustomPosition, "name" | "modules" | "nav_order" | "own_leads_only" | "manages_team" | "sells">> & CustomPosition {
  const c = custom.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase());
  const base = builtinAccess(c?.based_on || name).access;
  const baseKeys = base === ALL_ACCESS ? allKeys : base;
  const builtinSells = /(sales rep|writing agent|producer|booker|assistant)/i.test(name);
  return {
    ...c, name: c?.name || name, based_on: c?.based_on ?? name,
    modules: c?.modules ?? [...baseKeys], nav_order: c?.nav_order ?? [],
    own_leads_only: builtinSells || !!c?.own_leads_only, manages_team: /(owner|operations|lead \/ senior)/i.test(name) || !!c?.manages_team,
    sells: builtinSells || !!c?.sells,
  };
}

export const isOwnerPosition = (name: string) => /owner/i.test(name);
export const isBuiltin = (firmType: FirmTypeKey, name: string) => builtinPositions(firmType).some((p) => p.toLowerCase() === name.trim().toLowerCase());
/** The built-in rules that can't be switched off (the database keeps them too). */
export const lockedOwnLeads = (name: string) => /(sales rep|writing agent|producer|booker|assistant)/i.test(name);
export const lockedManager = (name: string) => /(owner|operations|lead \/ senior)/i.test(name);

export function toggle(list: string[], key: string, on: boolean): string[] {
  const s = new Set(list);
  if (on) s.add(key); else s.delete(key);
  return [...s];
}

/** A position name the firm can save: 1–60 characters, not taken (ignoring case), never a second owner. */
export function positionNameProblem(name: string, taken: string[], current?: string): string | null {
  const n = name.trim();
  if (!n) return "Give the position a name.";
  if (n.length > 60) return "Keep the name under 60 characters.";
  if (/owner/i.test(n) && !(current && /owner/i.test(current))) return "There is one owner position; pick another name.";
  if (taken.some((t) => t.trim().toLowerCase() === n.toLowerCase() && t.trim().toLowerCase() !== (current || "").trim().toLowerCase())) return "That name is taken.";
  return null;
}

// ── History: one timeline per person and per firm, from firm_change_log + firm_login_log ──
export interface ChangeRow { changed_at: string; table_name: string; action: string; changed_by: string | null; row_id: string | null; before: any; after: any }
export interface LoginRow { signed_in_at: string; user_id: string; aal?: string | null }
export interface HistoryItem { at: string; who: string | null; text: string; kind: "team" | "access" | "login" }

const FIELD: Record<string, string> = { position: "Position", status: "Status", title: "Job title", sells: "Works own leads", team_id: "Team",
  extra_modules: "Extra pages", removed_modules: "Removed pages", email: "Email", full_name: "Name", phone: "Phone", backup_user_id: "Backup" };
const show = (v: any) => (Array.isArray(v) ? (v.length ? v.join(", ") : "none") : v === true ? "yes" : v === false ? "no" : v == null || v === "" ? "—" : String(v));

export function historyItems(changes: ChangeRow[], logins: LoginRow[], names: Record<string, string>, opts: { userId?: string | null; memberId?: string | null } = {}): HistoryItem[] {
  const who = (id: string | null) => (id ? names[id] || "NewLight staff" : "System");
  const out: HistoryItem[] = [];
  for (const c of changes) {
    // Dec 30 2026 (Niko): NewLight staff's own changes and sign-ins stay off the firm's History (they're kept on the
    // admin side, AdminTeamsHub). Only the firm's own people (names) and the system show here.
    if (c.changed_by && !names[c.changed_by]) continue;
    if (c.table_name === "firm_team_members") {
      if (opts.memberId && c.row_id !== opts.memberId) continue;
      const name = c.after?.full_name || c.before?.full_name || c.after?.email || c.before?.email || "Someone";
      if (c.action === "insert") { out.push({ at: c.changed_at, who: who(c.changed_by), text: `Added ${name} as ${c.after?.position || "—"}`, kind: "team" }); continue; }
      if (c.action === "delete") { out.push({ at: c.changed_at, who: who(c.changed_by), text: `Deleted ${name}`, kind: "team" }); continue; }
      for (const k of Object.keys(FIELD)) {
        const a = c.before?.[k], b = c.after?.[k];
        if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
        out.push({ at: c.changed_at, who: who(c.changed_by), text: k === "status" ? `${name}: ${statusWord(b)}` : `${name}: ${FIELD[k]} ${show(a)} → ${show(b)}`,
          kind: ["extra_modules", "removed_modules", "position", "sells"].includes(k) ? "access" : "team" });
      }
    } else if (c.table_name === "firm_positions" && !opts.memberId) {
      const n = c.after?.name || c.before?.name || "A position";
      const text = c.action === "insert" ? `Position ${n} set up` : c.action === "delete" ? `Position ${n} deleted`
        : c.before?.name !== c.after?.name ? `Position renamed ${c.before?.name} → ${c.after?.name}`
        : c.after?.archived && !c.before?.archived ? `Position ${n} hidden` : `Position ${n} pages or layout changed`;
      out.push({ at: c.changed_at, who: who(c.changed_by), text, kind: "access" });
    }
  }
  for (const l of logins) {
    if (opts.userId && l.user_id !== opts.userId) continue;
    if (!names[l.user_id]) continue;
    out.push({ at: l.signed_in_at, who: names[l.user_id] || "Someone", text: `${names[l.user_id] || "Someone"} signed in${l.aal === "aal2" ? " (two-step passed)" : ""}`, kind: "login" });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
export const statusWord = (s: string) => ({ added: "added, not invited", invited: "invited", active: "active", paused: "paused (no access)", removed: "removed (no access)" } as Record<string, string>)[s] || s;

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const historyCsv = (items: HistoryItem[]) => ["When,Who,What,Kind", ...items.map((i) => [i.at, i.who || "", i.text, i.kind].map(csvCell).join(","))].join("\n");

export interface TeamCsvRow { firm?: string; full_name: string | null; email: string; phone?: string | null; title?: string | null; position: string; team?: string | null; status: string; last_sign_in?: string | null; invited_at?: string | null }
export const teamCsv = (rows: TeamCsvRow[]) => ["Firm,Name,Email,Phone,Job title,Position,Team,Status,Last sign-in,Invited",
  ...rows.map((r) => [r.firm || "", r.full_name || "", r.email, r.phone || "", r.title || "", r.position, r.team || "", r.status, r.last_sign_in || "", r.invited_at || ""].map((v) => csvCell(String(v))).join(","))].join("\n");
