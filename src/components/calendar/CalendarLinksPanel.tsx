import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";

/**
 * Calendar links (Dec 28 2026, Niko · Day 3) — no Google/Microsoft app needed.
 * 1. "Add your meetings to your calendar": a private feed link (calendar-feed) to subscribe to in Google/Outlook/Apple.
 * 2. "Block your busy times": paste your calendar's private iCal link; calendar-busy-sync reads it hourly so those
 *    times can't be booked on your booking links (times only, never titles).
 */
const FEED_BASE = `${import.meta.env.VITE_SUPABASE_URL || "https://irvrmkshjcyabjubihmp.supabase.co"}/functions/v1/calendar-feed?t=`;

export function CalendarLinksPanel() {
  const [st, setSt] = useState<{ has_feed: boolean; busy_url: string | null; busy_synced_at: string | null; busy_error: string | null; busy_count: number } | null>(null);
  const [feed, setFeed] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [working, setWorking] = useState(false);
  const db = supabase as any;
  const load = useCallback(async () => {
    const { data } = await db.rpc("my_calendar_link");
    const row = (Array.isArray(data) ? data[0] : data) || { has_feed: false, busy_url: null, busy_synced_at: null, busy_error: null, busy_count: 0 };
    setSt(row); setBusy(row.busy_url || "");
  }, []);
  useEffect(() => { load(); }, [load]);

  const newFeed = async () => {
    if (st?.has_feed && !confirm("Make a new link? The old one stops working, so re-add the new one in your calendar.")) return;
    const { data, error } = await db.rpc("calendar_new_feed");
    if (error) { toast({ title: "Couldn't make the link", description: error.message, variant: "destructive" }); return; }
    const url = FEED_BASE + data;
    setFeed(url); await navigator.clipboard?.writeText(url).catch(() => {});
    toast({ title: "Link copied", description: "Paste it in Google Calendar → Other calendars → From URL, or Outlook → Add calendar → Subscribe from web." });
    load();
  };
  const saveBusy = async () => {
    setWorking(true);
    const { error } = await db.rpc("calendar_set_busy_url", { p_url: busy.trim() || null });
    if (error) { setWorking(false); toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    if (busy.trim()) {
      const { data } = await db.functions.invoke("calendar-busy-sync", { body: { action: "mine" } });
      if (data?.error) toast({ title: "Saved, but your calendar couldn't be read", description: data.error, variant: "destructive" });
      else toast({ title: "Busy times connected", description: `${data?.count ?? 0} busy times in the next 60 days now block your booking links.` });
    } else toast({ title: "Busy times disconnected" });
    setWorking(false); load();
  };

  const synced = st?.busy_synced_at ? new Date(st.busy_synced_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;
  return (
    <section className="space-y-3">
      <div className="text-xs uppercase tracking-wider text-white/50 font-semibold">Your own calendar</div>
      <div className="space-y-1.5">
        <p className="text-sm text-white/85">Add your meetings to your calendar</p>
        <p className="text-[11px] text-white/45">A private link your Google, Outlook or Apple calendar subscribes to. New and moved meetings show up there within a few hours (Google can take up to a day).</p>
        {feed && <Input readOnly value={feed} onFocus={(e) => e.currentTarget.select()} className="bg-white/5 border-white/10 text-white h-9 text-xs" />}
        <button type="button" onClick={newFeed} className="rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/5">
          {st?.has_feed ? "Make a new link" : "Get my calendar link"}
        </button>
        {st?.has_feed && !feed && <p className="text-[11px] text-white/40">Your link is set up. For safety it's shown only once; make a new one if you lost it.</p>}
      </div>
      <div className="space-y-1.5">
        <p className="text-sm text-white/85">Block your busy times</p>
        <p className="text-[11px] text-white/45">Paste your calendar's private link. Google: Settings → your calendar → "Secret address in iCal format". Outlook: Settings → Calendar → Shared calendars → Publish → ICS. Only the times are read, never what the events are.</p>
        <div className="flex gap-2">
          <Input value={busy} onChange={(e) => setBusy(e.target.value)} placeholder="https://…/basic.ics" className="bg-white/5 border-white/10 text-white h-9 flex-1 text-xs" />
          <button type="button" onClick={saveBusy} disabled={working} className="rounded-md border border-white/15 px-3 text-xs font-semibold text-white/85 hover:bg-white/5 disabled:opacity-40">{working ? "Saving…" : "Save"}</button>
        </div>
        {st?.busy_url && (st.busy_error
          ? <p className="text-[11px] text-rose-300">{st.busy_error}</p>
          : <p className="text-[11px] text-emerald-300/80">{st.busy_count} busy times blocked{synced ? ` · checked ${synced}` : ""} · re-checked every hour</p>)}
      </div>
    </section>
  );
}
