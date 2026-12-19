import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarClock, FileSignature, PhoneCall, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Live sales items at the top of the sales to-do list on AI Insights (Dec 18 2026, Niko). Never stored: read from the
 * same data the sales nudges use (nl-sales-nudges / nl-speed-alerts), so they disappear the moment the work is done.
 *  - callbacks due today (or overdue) on leads still owned
 *  - meeting outcomes not logged 2h+ after a discovery / closing meeting (last 7 days)
 *  - Pay & Sign sent but not paid + signed
 * repUserId: one salesman's own; omitted = everyone (admin).
 */
const db = supabase as any;
const H = 3600_000;
interface Item { key: string; icon: any; text: string; to: string; tone: string }

export function SalesLiveItems({ repUserId }: { repUserId?: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const now = Date.now();
      const endToday = new Date(); endToday.setHours(23, 59, 59, 999);
      const mine = (q: any, col: string) => (repUserId ? q.eq(col, repUserId) : q);
      const [cb, ev, ps] = await Promise.all([
        mine(db.from("nl_bdr_leads").select("id, callback_at").is("released_at", null).not("callback_at", "is", null).lte("callback_at", endToday.toISOString()).limit(1000), "user_id"),
        mine(db.from("bdr_calendar_events").select("id, starts_at, ends_at").not("lead_id", "is", null).in("meeting_kind", ["discovery", "closing"])
          .gte("starts_at", new Date(now - 7 * 24 * H).toISOString()).lt("starts_at", new Date(now - 2 * H).toISOString())
          .or("attendance.is.null,attendance.not.in.(rescheduled,cancelled,no_show)").limit(1000), "user_id"),
        mine(db.from("crm_deals").select("id, pay_sign_sent_at").not("pay_sign_sent_at", "is", null).is("paid_signed_at", null).is("lost_at", null)
          .or("pay_sign_status.is.null,pay_sign_status.not.in.(paid_signed,no_charge)").limit(500), "assigned_user"),
      ]);
      const past = ((ev.data || []) as any[]).filter((e) => (Date.parse(e.ends_at || "") || Date.parse(e.starts_at) + H) + 2 * H < now);
      let missing = 0;
      for (let i = 0; i < past.length; i += 200) {
        const ids = past.slice(i, i + 200).map((e) => e.id);
        const { data } = await db.from("bdr_meeting_outcomes").select("event_id").in("event_id", ids);
        const done = new Set(((data || []) as any[]).map((o) => o.event_id));
        missing += ids.filter((id) => !done.has(id)).length;
      }
      const callbacks = (cb.data || []) as any[];
      const overdue = callbacks.filter((c) => Date.parse(c.callback_at) < now).length;
      const waiting = (ps.data || []) as any[];
      const old = waiting.filter((d) => Date.parse(d.pay_sign_sent_at) < now - 24 * H).length;
      const out: Item[] = [];
      if (callbacks.length) out.push({ key: "cb", icon: PhoneCall, tone: overdue ? "text-red-300" : "text-amber-200", text: `${callbacks.length} callback${callbacks.length === 1 ? "" : "s"} due today${overdue ? ` (${overdue} overdue)` : ""}`, to: repUserId ? "/employee/dialer" : "/admin/lead-organization" });
      if (missing) out.push({ key: "out", icon: CalendarClock, tone: "text-red-300", text: `${missing} meeting outcome${missing === 1 ? "" : "s"} not logged`, to: repUserId ? "/employee/calendar" : "/admin/meeting-vault" });
      if (waiting.length) out.push({ key: "ps", icon: FileSignature, tone: old ? "text-amber-200" : "text-sky-200", text: `${waiting.length} Pay & Sign waiting${old ? ` (${old} over a day)` : ""}`, to: "/admin/sales-pipeline" });
      if (alive) setItems(out);
    })().catch(() => alive && setItems([]));
    return () => { alive = false; };
  }, [repUserId]);

  if (!items || !items.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03]">
      <p className="flex items-center gap-1.5 px-3 pt-2 text-[10px] font-bold uppercase tracking-wider text-white/50"><Zap className="h-3 w-3 text-amber-300" />Live · from your pipeline</p>
      {items.map((x) => (
        <Link key={x.key} to={x.to} className="flex items-center gap-2.5 border-t border-white/[0.06] px-3 py-2 first-of-type:border-t-0 hover:bg-white/[0.04]">
          <x.icon className={`h-4 w-4 shrink-0 ${x.tone}`} /><span className="flex-1 text-sm text-white">{x.text}</span><ArrowUpRight className="h-3.5 w-3.5 text-white/40" />
        </Link>
      ))}
    </div>
  );
}
