import { supabase } from "@/integrations/supabase/client";

/**
 * Marking a client former (Dec 18 2026): billing and work already stop (nl-billing, the service lists and the AI
 * checks skip former clients). This also ends their future check-ins quietly: each one is first marked
 * "don't email the client" and then cancelled, so the sync deletes the Zoom meetings without sending twelve
 * cancellation emails, and a series never renews for a former client. Returns how many check-ins were cancelled.
 */
export async function endClientCheckins(clientId: string): Promise<number> {
  const db = supabase as any;
  const { data } = await db.from("bdr_calendar_events").select("id, metadata").eq("client_id", clientId).eq("meeting_kind", "service")
    .gt("starts_at", new Date().toISOString()).not("attendance", "in", "(cancelled,rescheduled)").limit(500);
  let n = 0;
  for (const r of (data || []) as any[]) {
    const { error: e1 } = await db.from("bdr_calendar_events").update({ metadata: { ...(r.metadata || {}), notify_client: false, ended_by_offboarding_at: new Date().toISOString() } }).eq("id", r.id);
    if (e1) continue;
    const { error: e2 } = await db.from("bdr_calendar_events").update({ attendance: "cancelled" }).eq("id", r.id);
    if (!e2) n++;
  }
  return n;
}
