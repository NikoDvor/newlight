import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { NEWLIGHT_SCOPE_FILTER } from "@/lib/newlightInternal";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";

/** Admin top-bar bell (Dec 2026): opens NewLight's notifications in admin; the dot shows only when something is unread. */
export function AdminBell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [unread, setUnread] = useState(0);
  const [v, setV] = useState(0);
  // Dec 26 2026: live — a new alert lights the bell within seconds, not on the next page change.
  useLiveRefresh(() => setV((x) => x + 1), ["notifications"], { debounceMs: 1000, fallbackMs: 300_000 });
  useEffect(() => {
    let alive = true;
    (supabase as any).from("notifications").select("id", { count: "exact", head: true })
      .or(NEWLIGHT_SCOPE_FILTER).eq("is_read", false)
      .then(({ count }: any) => { if (alive) setUnread(count || 0); });
    return () => { alive = false; };
  }, [pathname, v]);
  return (
    <button type="button" onClick={() => navigate("/admin/notifications")} aria-label="Notifications"
      title={unread ? `${unread} unread notification${unread === 1 ? "" : "s"}` : "Notifications"}
      className="p-2 rounded-xl transition-all duration-200 hover:bg-white/10 relative group">
      <Bell className="h-4 w-4 text-white/60 group-hover:text-white transition-colors" />
      {unread > 0 && (
        <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full" style={{
          background: "linear-gradient(135deg, hsl(197 92% 68%), hsl(211 96% 56%))",
          boxShadow: "0 0 10px hsla(211,96%,60%,.6)",
        }} />
      )}
    </button>
  );
}
