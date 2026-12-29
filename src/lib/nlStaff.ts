// NewLight's own team (Dec 26 2026): who can own a client account on NewLight's side, and everyone's names for
// history views. Owners: admins, Head of Operations, service / support staff and project managers (not salesmen).
import { supabase } from "@/integrations/supabase/client";

export const OWNER_ROLES = ["admin", "operator", "service_poc", "support_staff", "project_manager"] as const;
export interface NlStaff { user_id: string; name: string; role: string }

export async function loadNlStaff(): Promise<NlStaff[]> {
  const db = supabase as any;
  const { data: roles } = await db.from("user_roles").select("user_id, role").in("role", OWNER_ROLES as unknown as string[]);
  const ids = [...new Set(((roles || []) as { user_id: string }[]).map((r) => r.user_id))];
  if (!ids.length) return [];
  const { data: prof } = await db.from("employee_profiles").select("user_id, full_name, email").in("user_id", ids);
  const name = (id: string) => { const p = (prof || []).find((x: any) => x.user_id === id); return p?.full_name || p?.email || "NewLight staff"; };
  return ids.map((id) => ({ user_id: id, name: name(id), role: ((roles || []) as any[]).find((r) => r.user_id === id)?.role || "" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
