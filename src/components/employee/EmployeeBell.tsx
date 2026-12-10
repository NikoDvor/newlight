import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";

type Note = { id: string; title: string | null; message: string | null; is_read: boolean | null; created_at: string; linked_type: string | null; linked_id: string | null };

/** Where a notification takes the salesman. */
function target(n: Note): string {
  if (n.linked_type === "nl_bdr_lead" && n.linked_id) return `/employee/lead-organization?lead=${n.linked_id}`;
  if (n.linked_type === "crm_deal" && n.linked_id) return `/employee/pay-sign/${n.linked_id}`;
  if (n.linked_type === "bdr_calendar_event") return "/employee/calendar";
  return "/employee/generic";
}
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

/** Salesman notification bell (Dec 10 2026): their own alerts — callbacks, outcomes, Pay & Sign, expiries — live. */
export function EmployeeBell() {
  const { user } = useWorkspace();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const uid = user?.id;

  const load = useCallback(async () => {
    if (!uid) return;
    const { data } = await (supabase as any).from("notifications")
      .select("id, title, message, is_read, created_at, linked_type, linked_id")
      .eq("recipient_user_id", uid).order("created_at", { ascending: false }).limit(30);
    setNotes((data || []) as Note[]);
  }, [uid]);
  useLiveRefresh(load, ["notifications"], { debounceMs: 800 });

  const unread = notes.filter((n) => !n.is_read).length;
  const onOpen = async (v: boolean) => {
    setOpen(v);
    if (v && unread && uid) {
      setNotes((p) => p.map((n) => ({ ...n, is_read: true })));
      await (supabase as any).from("notifications").update({ is_read: true }).eq("recipient_user_id", uid).eq("is_read", false);
    }
  };

  return (
    <Popover open={open} onOpenChange={onOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Notifications" title={unread ? `${unread} new` : "Notifications"}
          className="relative grid h-9 w-9 place-items-center rounded-xl text-muted-foreground transition hover:bg-white/10 hover:text-foreground">
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold text-white"
              style={{ background: "linear-gradient(135deg, hsl(0 85% 60%), hsl(14 90% 55%))" }}>{unread > 9 ? "9+" : unread}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,360px)] p-0">
        <div className="border-b border-border/60 px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Notifications</div>
        <div className="max-h-[60vh] overflow-y-auto">
          {notes.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Nothing yet. Callbacks, outcomes due and Pay & Sign alerts show here.</p>
          ) : notes.map((n) => (
            <button key={n.id} type="button" onClick={() => { setOpen(false); navigate(target(n)); }}
              className="block w-full border-b border-border/40 px-3 py-2.5 text-left transition hover:bg-white/5">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-semibold leading-snug">{n.title || "Notification"}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">{ago(n.created_at)}</span>
              </div>
              {n.message && <p className="mt-0.5 line-clamp-3 text-[12px] leading-snug text-muted-foreground">{n.message}</p>}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
