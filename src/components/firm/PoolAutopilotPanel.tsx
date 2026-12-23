/**
 * Pool autopilot (Dec 23 2026, Niko · sub-account Dialer plan Phase 5). Managers pick states and plan size; every morning
 * the firm's pool gets new retirement-plan sponsors from public DOL Form 5500 filings (business lines, public record),
 * and sponsors already in the pool get a re-alert when a newer filing shows a real change. Off by default.
 * Data: firm_set_autopilot / firm_autopilot_preview / nl_plan_sponsor_feed_status / nl_new_ingest_key (migration 0095).
 */
import { useCallback, useEffect, useState } from "react";
import { Bot, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { defaultAutopilot, type Autopilot } from "@/lib/dol5500";

const db = supabase as any;
const inp = "rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/35";
const STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");

export function PoolAutopilotPanel({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const { isAdmin } = useWorkspace();
  const [ap, setAp] = useState<Autopilot & { last_run?: { at: string; added: number; realerts: number } } | null>(null);
  const [prev, setPrev] = useState<{ matching: number; in_pool: number; waiting: number; feed_year: number | null } | null>(null);
  const [feed, setFeed] = useState<any>(null);
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [{ data: s }, { data: team }] = await Promise.all([
      db.from("firm_compliance_settings").select("dialer_settings").eq("client_id", clientId).maybeSingle(),
      db.from("firm_team_members").select("states").eq("client_id", clientId),
    ]);
    const licensed = [...new Set((team || []).flatMap((t: any) => (Array.isArray(t.states) ? t.states : [])).map((x: string) => String(x).toUpperCase()).filter((x: string) => STATES.includes(x)))] as string[];
    setAp({ ...defaultAutopilot(licensed), ...(s?.dialer_settings?.autopilot || {}) });
    if (isAdmin) db.rpc("nl_plan_sponsor_feed_status").then(({ data }: any) => setFeed(data || null));
  }, [clientId, isAdmin]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!ap) return;
    const t = setTimeout(() => db.rpc("firm_autopilot_preview", { p_client_id: clientId, p_states: ap.states, p_min: ap.min_participants, p_max: ap.max_participants }).then(({ data }: any) => setPrev(data || null)), 400);
    return () => clearTimeout(t);
  }, [clientId, ap?.states.join(","), ap?.min_participants, ap?.max_participants]);

  const save = async (runNow: boolean, next = ap) => {
    if (!next) return;
    if (next.on && !next.states.length) return toast.error("Pick at least one state.");
    setBusy(true);
    const { last_run, ...settings } = next as any;
    const { data, error } = await db.rpc("firm_set_autopilot", { p_client_id: clientId, p_settings: settings, p_run_now: runNow });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(runNow && data?.added != null ? `${data.added} plan sponsors added to your pool` : "Saved");
    load();
  };
  const makeKey = async () => {
    if (feed?.key_set_at && !window.confirm("Make a new loader key? The GitHub secret must be updated.")) return;
    const { data, error } = await db.rpc("nl_new_ingest_key", { p_name: "dol5500" });
    if (error) return toast.error(error.message);
    setKey(data);
  };

  if (!canManage || !ap) return null;
  const toggleState = (s: string) => setAp({ ...ap, states: ap.states.includes(s) ? ap.states.filter((x) => x !== s) : [...ap.states, s] });
  return (
    <div className="rounded-2xl border border-white/10 p-4 sm:p-5 space-y-3" style={{ background: "rgba(255,255,255,0.03)" }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-white flex items-center gap-2"><Bot className="h-4 w-4" /> Pool autopilot · retirement plan sponsors</p>
          <p className="mt-1 text-[12px] text-white/55">Every morning, companies with a 401(k) or other retirement plan in your states are added to your pool from their public DOL Form 5500 filings: business phone, plan size, assets, plan year and recordkeeper. When a company files again with a big change (assets up or down a quarter, crossing 100 participants), it's flagged on the lead.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-white"><input type="checkbox" checked={ap.on} onChange={(e) => { const n = { ...ap, on: e.target.checked }; setAp(n); save(false, n); }} /> {ap.on ? "On" : "Off"}</label>
      </div>
      <div className="flex flex-wrap gap-1">{STATES.map((s) => <button key={s} type="button" onClick={() => toggleState(s)} className={`rounded px-1.5 py-0.5 text-[11px] ${ap.states.includes(s) ? "bg-[hsl(211,96%,56%)] text-white" : "bg-white/5 text-white/45"}`}>{s}</button>)}</div>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-[11px] text-white/55">Fewest participants<input className={`${inp} mt-1 w-full`} inputMode="numeric" value={ap.min_participants} onChange={(e) => setAp({ ...ap, min_participants: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></label>
        <label className="text-[11px] text-white/55">Most participants<input className={`${inp} mt-1 w-full`} inputMode="numeric" value={ap.max_participants} onChange={(e) => setAp({ ...ap, max_participants: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></label>
        <label className="text-[11px] text-white/55">New per day (max 200)<input className={`${inp} mt-1 w-full`} inputMode="numeric" value={ap.daily} onChange={(e) => setAp({ ...ap, daily: Math.min(200, Number(e.target.value.replace(/\D/g, "")) || 1) })} /></label>
      </div>
      <p className="text-[12px] text-white/60">{prev ? `${prev.matching.toLocaleString()} sponsors match${prev.feed_year ? ` (filings through ${prev.feed_year})` : ""} · ${prev.in_pool} in your pool · ${prev.waiting} waiting to be claimed` : "Checking…"}{ap.last_run ? ` · last run ${new Date(ap.last_run.at).toLocaleDateString()}: ${ap.last_run.added} added, ${ap.last_run.realerts} re-alerts` : ""}</p>
      {prev && !prev.feed_year && <p className="text-[11px] text-amber-300/90">The sponsor feed hasn't loaded yet. NewLight turns it on; your settings are kept until then.</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => save(false)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85">Save</button>
        <button disabled={busy || !ap.on} onClick={() => save(true)} className="rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Save and add today's now</button>
      </div>
      <p className="text-[11px] text-white/40">These are business lines from public filings. Your Do Not Call list, numbers already in your Dialer and the calling-hours rules still apply. Never mention a company's plan numbers as advice; use them to ask good questions.</p>

      {isAdmin && (
        <div className="rounded-xl border border-white/10 p-3">
          <p className="text-xs font-semibold text-white flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" /> NewLight feed (admins only)</p>
          <p className="mt-1 text-[11px] text-white/55">{feed ? `${Number(feed.sponsors || 0).toLocaleString()} sponsors loaded${feed.latest_year ? `, filings through ${feed.latest_year}` : ""}${feed.last_used_at ? ` · last load ${new Date(feed.last_used_at).toLocaleDateString()}${feed.last_note ? ` (${feed.last_note})` : ""}` : ""}. ` : ""}The monthly GitHub Action "Load DOL 5500 sponsors" needs the secrets DOL_INGEST_URL and DOL_LOADER_KEY.</p>
          {key ? (
            <div className="mt-2"><p className="text-[11px] text-emerald-200">Copy now — shown once. Paste it as the DOL_LOADER_KEY secret.</p><input readOnly value={key} className={`${inp} mt-1 w-full font-mono text-[11px]`} onFocus={(e) => e.currentTarget.select()} />
              <p className="mt-1 text-[11px] text-white/50">DOL_INGEST_URL = {import.meta.env.VITE_SUPABASE_URL}/functions/v1/dol5500-ingest</p></div>
          ) : <button onClick={makeKey} className="mt-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85">{feed?.key_set_at ? "Make a new loader key" : "Make the loader key"}</button>}
        </div>
      )}
    </div>
  );
}
