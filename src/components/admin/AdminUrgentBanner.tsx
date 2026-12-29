// Dec 29 2026 (Niko): a big red banner across the admin app for urgent one-off alerts (first use: Google's reply to the
// Connect Calendar verification, written by the daily Gmail check). Shows the signed-in person's unread
// notifications of the urgent types until they tap "Got it" (marks them read).
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle } from "lucide-react";

export const URGENT_TYPES = ["google_verification"];
type Row = { id: string; title: string; message: string | null };

export function AdminUrgentBanner({ userId }: { userId?: string | null }) {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    if (!userId) return;
    let live = true;
    (supabase as any).from("notifications").select("id, title, message").is("client_id", null)
      .eq("recipient_user_id", userId).eq("is_read", false).in("type", URGENT_TYPES).order("created_at", { ascending: false }).limit(3)
      .then(({ data }: any) => { if (live) setRows((data || []) as Row[]); });
    return () => { live = false; };
  }, [userId]);
  if (!rows.length) return null;
  const dismiss = async (id: string) => {
    setRows((r) => r.filter((x) => x.id !== id));
    await (supabase as any).from("notifications").update({ is_read: true }).eq("id", id);
  };
  return (
    <div className="space-y-2 px-4 pt-3 sm:px-6 lg:px-10">
      {rows.map((r) => (
        <div key={r.id} role="alert" className="flex items-start gap-3 rounded-xl border border-red-400/60 bg-red-600 px-4 py-3 text-white shadow-lg">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{r.title}</p>
            {r.message && <p className="mt-0.5 text-sm text-white/90">{r.message}</p>}
          </div>
          <button type="button" onClick={() => dismiss(r.id)} className="shrink-0 rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25">Got it</button>
        </div>
      ))}
    </div>
  );
}
