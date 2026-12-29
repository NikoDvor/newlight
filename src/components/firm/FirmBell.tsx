import { PushToggle } from "@/components/PushToggle";
// The firm's own bell (Dec 26 2026, Niko: everything between NewLight and the sub-accounts). Shows what the marketing
// team sends the firm — content waiting for approval, content live, work done, reports sent, help replies — live.
// Rows: notifications with the firm's client_id; recipient null = the firm's managers, a user id = that person.
// Salespeople see only their own. Written by private.firm_notify (migration 0106) and sendForApproval.
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { firmNoteLink, type FirmNote } from "@/lib/firmNotes";

const db = supabase as any;

export function FirmBell({ clientId, userId, managers }: { clientId: string; userId: string | null; managers: boolean }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<FirmNote[]>([]);
  const [open, setOpen] = useState(false);
  const load = useCallback(async () => {
    if (!userId) return;
    let q = db.from("notifications").select("id, type, title, message, linked_type, linked_id, is_read, created_at, recipient_user_id").eq("client_id", clientId);
    q = managers ? q.or(`recipient_user_id.is.null,recipient_user_id.eq.${userId}`) : q.eq("recipient_user_id", userId);
    const { data } = await q.order("created_at", { ascending: false }).limit(30);
    setRows((data || []) as FirmNote[]);
  }, [clientId, userId, managers]);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load, ["notifications"], { debounceMs: 800, fallbackMs: 300_000 });
  const unread = rows.filter((r) => !r.is_read).length;
  const mark = async (ids: string[]) => {
    if (!ids.length) return;
    setRows((rs) => rs.map((r) => (ids.includes(r.id) ? { ...r, is_read: true } : r)));
    await db.from("notifications").update({ is_read: true }).in("id", ids);
  };
  const go = (n: FirmNote) => {
    mark([n.id]); setOpen(false);
    const to = firmNoteLink(n);
    if (to === "help") window.dispatchEvent(new Event("nl-open-help"));
    else if (to) navigate(to);
  };
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-label="Notifications" title={unread ? `${unread} new` : "Notifications"} className="relative rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white">
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute right-1 top-1 min-w-[14px] rounded-full bg-[hsl(var(--firm-accent,211_96%_56%))] px-1 text-[9px] font-bold leading-[14px] text-white" style={{ background: "var(--firm-primary, hsl(211,96%,56%))" }}>{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-[min(92vw,360px)] overflow-hidden rounded-xl border border-white/10 shadow-2xl" style={{ background: "hsl(218,42%,10%)" }}>
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
              <p className="text-xs font-semibold text-white">Notifications</p>
              <PushToggle compact />
              {unread > 0 && <button onClick={() => mark(rows.filter((r) => !r.is_read).map((r) => r.id))} className="inline-flex items-center gap-1 text-[11px] text-white/55 hover:text-white"><CheckCheck className="h-3 w-3" />Mark all read</button>}
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              {!rows.length ? <p className="px-3 py-6 text-center text-xs text-white/45">Nothing new. Approvals, reports and replies show up here.</p> : rows.map((n) => (
                <button key={n.id} onClick={() => go(n)} className={`flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-white/5 ${n.is_read ? "opacity-60" : ""}`}>
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.is_read ? "bg-transparent" : n.type === "approval" ? "bg-amber-400" : "bg-sky-400"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-white">{n.title}</span>
                    {n.message && <span className="mt-0.5 block line-clamp-2 text-[11px] text-white/55">{n.message}</span>}
                    <span className="mt-0.5 block text-[10px] text-white/35">{new Date(n.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
