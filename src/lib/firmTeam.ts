// Firm team by position (Dec 15 2026). Pure; tested in src/test/firmTeam.test.ts.
import { customFor } from "@/lib/firmModules";
import { createContext, useContext } from "react";

export interface TeamMember {
  id: string; client_id: string; full_name: string | null; email: string; phone?: string | null; position: string;
  license?: string | null; states?: string | null; user_id?: string | null;
  status: "added" | "invited" | "active" | "paused" | "removed"; invited_at?: string | null;
  /** Dec 26 2026 (migration 0103): one person's extra / removed pages, sub-team, pause, backup. */
  extra_modules?: string[] | null; removed_modules?: string[] | null; team_id?: string | null;
  paused_at?: string | null; backup_user_id?: string | null; created_at?: string | null; updated_at?: string | null; meeting_room_url?: string | null;
  /** Dec 22 2026: the person's own job title (shown everywhere); `position` stays their access level. */
  title?: string | null;
  /** Dec 22 2026: also works their own leads (dialer, leads, calendar, sales board), whatever the position. */
  sells?: boolean | null;
}
/** What to call a team member: their own title, else their position. */
export const memberTitle = (m: Pick<TeamMember, "title" | "position">) => (m.title || "").trim() || m.position;
export interface RosterPerson { name?: string; email?: string; phone?: string; role?: string; license?: string; states?: string }

const MANAGER = /(owner|operations|lead \/ senior)/i;
/** Positions that may change the firm's team (matches private.firm_can_manage_team). */
export const managesTeam = (position: string | null | undefined) => !!position && (MANAGER.test(position) || !!customFor(position)?.manages_team);
/** The app role an invite gives: owners get client_owner, everyone else client_team. */
export const inviteRoleFor = (position: string) => (/owner/i.test(position) ? "client_owner" : "client_team");
export const emailKey = (e: string | null | undefined) => (e || "").trim().toLowerCase();
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

/** Activation Meeting (4) people who aren't on the team yet (matched by email). */
export function rosterNotAdded(roster: RosterPerson[], members: Pick<TeamMember, "email" | "status">[]): RosterPerson[] {
  const have = new Set(members.filter((m) => m.status !== "removed").map((m) => emailKey(m.email)));
  const seen = new Set<string>();
  return roster.filter((p) => {
    const k = emailKey(p.email);
    if (!k || have.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Who is using the firm account: their own position (null = sees everything) and whether they manage the team. */
export interface FirmSession { position: string | null; myPosition: string | null; canManageTeam: boolean; previewing: boolean; sells?: boolean; title?: string | null }
export const FirmSessionContext = createContext<FirmSession>({ position: null, myPosition: null, canManageTeam: false, previewing: false });
export const useFirmSession = () => useContext(FirmSessionContext);

/**
 * The position that limits the app. NewLight admins see everything unless previewing; firm users get their own
 * position; a firm owner with no team row yet sees everything; anyone else with no row sees the dashboard only.
 */
export function effectivePosition(opts: { isAdmin: boolean; preview: string | null; myPosition: string | null; isOwnerRole: boolean }): string | null {
  if (opts.isAdmin) return opts.preview;
  if (opts.myPosition) return opts.myPosition;
  return opts.isOwnerRole ? null : "No position yet";
}
