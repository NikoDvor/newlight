import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { CalendarLinkHelp } from "@/components/calendar/CalendarLinkHelp";
import { getAccountScope } from "@/lib/accountScope";

const SHOW_FEED = false;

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

  // Dec 28 2026: live sync (Connect Calendar) — shown once Google / Microsoft keys are set on the server.
  const [avail, setAvail] = useState<string[]>([]);
  const [conns, setConns] = useState<{ provider: string; account_email: string | null; status: string; last_error: string | null; last_sync_at: string | null }[]>([]);
  const loadConns = useCallback(async () => {
    const [{ data: st }, { data: cs }] = await Promise.all([db.functions.invoke("calendar-oauth", { body: { action: "status" } }), db.rpc("my_calendar_connections")]);
    setAvail(st?.available || []); setConns(cs || []);
  }, []);
  useEffect(() => {
    loadConns();
    const q = new URLSearchParams(window.location.search); const r = q.get("calendar");
    if (r) {
      const words: Record<string, string> = { connected: "Calendar connected. Your meetings go in and busy times come back every 15 minutes.", cancelled: "Connecting was cancelled.", expired: "That took too long. Try again.", failed: "Couldn't connect. Try again.", "not-set-up": "That calendar isn't switched on yet." };
      toast({ title: words[r] || "Calendar", variant: r === "connected" ? undefined : "destructive" });
      q.delete("calendar"); history.replaceState(null, "", window.location.pathname + (q.toString() ? `?${q}` : ""));
    }
  }, [loadConns]);
  const connect = async (provider: string) => {
    const { data, error } = await db.functions.invoke("calendar-oauth", { body: { action: "start", provider, return_to: window.location.pathname } });
    if (error || !data?.url) { toast({ title: "Couldn't start", description: data?.error || error?.message, variant: "destructive" }); return; }
    window.location.href = data.url;
  };
  // Dec 28 2026: "Sync now" — sends meetings and reads busy times right away instead of waiting for the 15-minute run.
  const [syncing, setSyncing] = useState(false);
  const syncNow = async () => {
    setSyncing(true);
    try {
      const { data, error } = await db.functions.invoke("calendar-oauth", { body: { action: "sync" } });
      if (error || !data?.ok) toast({ title: "Couldn't sync", description: "Try again in a minute, or reconnect.", variant: "destructive" });
      else toast({ title: "Calendar synced", description: "Meetings sent and busy times updated." });
    } finally { setSyncing(false); loadConns(); load(); }
  };
  const disconnect = async (provider: string) => {
    if (!confirm("Disconnect this calendar? Meetings already added stay in it.")) return;
    await db.rpc("calendar_disconnect", { p_provider: provider }); loadConns();
  };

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
      {getAccountScope() && <MeetingRoomField />}
      {avail.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
          <p className="text-sm text-white/85">Connect your calendar (live)</p>
          <p className="text-[11px] text-white/45">Best option: your meetings appear in your calendar right away, and your busy times block bookings within 15 minutes.</p>
          {(["google", "microsoft"] as const).filter((p) => avail.includes(p)).map((p) => {
            const c = conns.find((x) => x.provider === p);
            const name = p === "google" ? "Google Calendar" : "Outlook / Microsoft 365";
            return (
              <div key={p} className="flex flex-wrap items-center gap-2 text-xs">
                {c ? <>
                  <span className={c.status === "active" ? "text-emerald-300" : "text-amber-300"}>{name}: {c.account_email || "connected"}{c.status !== "active" ? ` · ${c.last_error || "needs attention"}` : ""}</span>
                  {c.status !== "active" && <button type="button" onClick={() => connect(p)} className="rounded-md border border-white/15 px-2 py-1 font-semibold text-white/85">Reconnect</button>}
                  {c.status === "active" && <button type="button" disabled={syncing} onClick={syncNow} className="rounded-md border border-white/15 px-2 py-1 font-semibold text-white/85 disabled:opacity-50">{syncing ? "Syncing…" : "Sync now"}</button>}
                  <button type="button" onClick={() => disconnect(p)} className="text-white/45 underline">Disconnect</button>
                  {c.last_sync_at && <span className="w-full text-[11px] text-white/40">Last synced {new Date(c.last_sync_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>}
                </> : <button type="button" onClick={() => connect(p)} className="rounded-md border border-white/15 px-3 py-1.5 font-semibold text-white/85 hover:bg-white/5">Connect {name}</button>}
              </div>
            );
          })}
        </div>
      )}
      {/* Dec 30 2026 (Niko): "Add your meetings to your calendar" (the feed link) is hidden for now. */}
      {SHOW_FEED && <div className="space-y-1.5">
        <p className="text-sm text-white/85">Add your meetings to your calendar</p>
        <p className="text-[11px] text-white/45">A private link your Google, Outlook or Apple calendar subscribes to. New and moved meetings show up there within a few hours (Google can take up to a day).</p>
        {feed && <Input readOnly value={feed} onFocus={(e) => e.currentTarget.select()} className="bg-white/5 border-white/10 text-white h-9 text-xs" />}
        <button type="button" onClick={newFeed} className="rounded-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/5">
          {st?.has_feed ? "Make a new link" : "Get my calendar link"}
        </button>
        {st?.has_feed && !feed && <p className="text-[11px] text-white/40">Your link is set up. For safety it's shown only once; make a new one if you lost it.</p>}
      </div>}
      <div className="space-y-1.5">
        <p className="text-sm text-white/85">Show your calendar and block your busy times</p>
        <p className="text-[11px] text-white/45">Paste your calendar's private link. Your events show on My Calendar as busy and can't be booked over. Only the times are read, never what the events are.</p>
        <CalendarLinkHelp />
        <div className="flex gap-2">
          <Input value={busy} onChange={(e) => setBusy(e.target.value)} placeholder="https://…/basic.ics" className="bg-white/5 border-white/10 text-white h-9 flex-1 text-xs" />
          <button type="button" onClick={saveBusy} disabled={working} className="rounded-md border border-white/15 px-3 text-xs font-semibold text-white/85 hover:bg-white/5 disabled:opacity-40">{working ? "Saving…" : "Save"}</button>
        </div>
        {st?.busy_url && (st.busy_error
          ? <p className="text-[11px] text-rose-300">{st.busy_error}</p>
          : <p className="text-[11px] text-emerald-300/80">{st.busy_count} busy times blocked{synced ? ` · checked ${synced}` : ""} · re-checked every 15 minutes</p>)}
      </div>
    </section>
  );
}

/** Dec 30 2026 (Niko): the Zoom (or Teams / Meet) link that goes on every meeting booked with you — confirmation emails,
 *  reminders and calendar invites use it ({meeting_link}). Saved on your team row (firm_team_members.meeting_room_url). */
function MeetingRoomField() {
  const scope = getAccountScope();
  const [v, setV] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !scope) return;
      const { data } = await (supabase as any).from("firm_team_members").select("meeting_room_url").eq("client_id", scope.clientId).eq("user_id", user.id).maybeSingle();
      setV(data?.meeting_room_url || ""); setSaved(data?.meeting_room_url || null);
    })();
  }, [scope?.clientId]);
  const save = async () => {
    const url = v.trim();
    if (url && !/^https:\/\/[^\s]+\.[^\s]+/i.test(url)) { toast({ title: "Paste the full link", description: "It starts with https:// (for example https://zoom.us/j/1234567890).", variant: "destructive" }); return; }
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = scope!.asUserId
      ? await (supabase as any).from("firm_team_members").update({ meeting_room_url: url || null }).eq("client_id", scope!.clientId).eq("user_id", user!.id)
      : await (supabase as any).rpc("firm_set_my_room", { p_client_id: scope!.clientId, p_url: url || null });
    setBusy(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    setSaved(url || null); toast({ title: url ? "Meeting link saved" : "Meeting link removed" });
  };
  return (
    <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
      <p className="text-sm text-white/85">Your Zoom link (goes on every meeting booked with you)</p>
      <p className="text-[11px] text-white/45">In Zoom: Meetings → Personal Room → copy the invite link. Teams or Google Meet links work too. It's added to booking confirmations, reminders and calendar invites.</p>
      <div className="flex gap-2">
        <Input value={v} onChange={(e) => setV(e.target.value)} placeholder="https://zoom.us/j/1234567890" className="bg-white/5 border-white/10 text-white h-9 flex-1 text-xs" />
        <button type="button" onClick={save} disabled={busy || v.trim() === (saved || "")} className="rounded-md border border-white/15 px-3 text-xs font-semibold text-white/85 hover:bg-white/5 disabled:opacity-40">{busy ? "Saving…" : "Save"}</button>
      </div>
      {!saved && <p className="text-[11px] text-amber-200/80">No link yet, so meetings booked with you have no video link.</p>}
    </div>
  );
}
