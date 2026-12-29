// Tour progress per person, kept on their login (user metadata) so it follows them to every device.
// nl_tour = { [portal]: { seen_at, done_at, at } } — "at" is the step key to resume from.
import { supabase } from "@/integrations/supabase/client";
import type { Portal } from "./types";

export interface TourProgress { seen_at?: string; done_at?: string; at?: string }
type All = Partial<Record<Portal, TourProgress>>;

export async function readProgress(portal: Portal): Promise<TourProgress> {
  const { data } = await supabase.auth.getUser();
  const all = ((data.user?.user_metadata as any)?.nl_tour || {}) as All;
  return all[portal] || {};
}
export async function saveProgress(portal: Portal, patch: TourProgress): Promise<void> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  const all = { ...(((data.user.user_metadata as any)?.nl_tour || {}) as All) };
  all[portal] = { ...(all[portal] || {}), ...patch };
  await supabase.auth.updateUser({ data: { nl_tour: all } });
}
/** Should the tour open by itself? Only a firm's own people, the first time (not staff previewing, not "Login as"). */
export const shouldAutoStart = (p: TourProgress, d: { isStaff: boolean; impersonating: boolean }) => !d.isStaff && !d.impersonating && !p.seen_at;
