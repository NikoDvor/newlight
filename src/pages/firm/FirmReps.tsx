// Sales reps inside a firm account (Dec 26 2026, Niko: the team must be connected). One file per person who sells,
// read from the firm's own team (firm_team_members), never NewLight's contractor paperwork. Adding and changing
// people happens in Team & Access; this page shows each rep's calendar and booking link, meeting room, licenses,
// sign-ins and this week's numbers.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Copy, ExternalLink, Phone, UserPlus, Video } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { isSalesperson } from "@/lib/firmModules";
import { positionName } from "@/lib/firmModules";
import { repWords } from "@/lib/firmWorkspace";
import { useFirmSession, type TeamMember } from "@/lib/firmTeam";

const db = supabase as any;
const card = { background: "hsla(218,42%,10%,.72)" };
interface Rep extends TeamMember { slug: string | null; lastIn: string | null; dials: number; booked: number; held: number }

export default function FirmReps() {
  const scope = getAccountScope()!;
  const rw = repWords(scope.firmType);
  const { canManageTeam } = useFirmSession();
  const [reps, setReps] = useState<Rep[] | null>(null);
  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const { data: team } = await db.from("firm_team_members").select("*").neq("status", "removed").order("full_name");
      const sellers = ((team || []) as TeamMember[]).filter((m) => m.sells || isSalesperson(m.position));
      const ids = sellers.map((m) => m.user_id).filter(Boolean) as string[];
      const [cals, logins, calls, meets] = ids.length ? await Promise.all([
        db.from("firm_bdr_calendars").select("user_id, booking_slug, is_template").in("user_id", ids),
        db.from("firm_login_log").select("user_id, signed_in_at").in("user_id", ids).order("signed_in_at", { ascending: false }).limit(2000),
        db.from("firm_bdr_call_outcomes").select("bdr_user_id").in("bdr_user_id", ids).gte("logged_at", since).limit(20000),
        db.from("firm_bdr_calendar_events").select("user_id, created_at, starts_at, attendance").in("user_id", ids).gte("starts_at", since).limit(5000),
      ]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
      setReps(sellers.map((m) => {
        const u = m.user_id;
        const ev = ((meets.data || []) as any[]).filter((e) => e.user_id === u);
        return {
          ...m, slug: ((cals.data || []) as any[]).find((c) => c.user_id === u && !c.is_template)?.booking_slug || null,
          lastIn: ((logins.data || []) as any[]).find((l) => l.user_id === u)?.signed_in_at || null,
          dials: ((calls.data || []) as any[]).filter((c) => c.bdr_user_id === u).length,
          booked: ev.filter((e) => e.created_at >= since).length, held: ev.filter((e) => /held|showed|attended|completed/i.test(e.attendance || "")).length,
        };
      }));
    })();
  }, []);
  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success("Link copied"));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-xl font-bold text-white">{rw.many}</h1>
          <p className="text-xs text-white/50">Everyone who works leads: their booking link, meeting room, licenses and this week's numbers.</p></div>
        {canManageTeam && <Link to="/firm/positions" className="rounded-lg px-3 py-2 text-xs font-semibold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}><UserPlus className="mr-1 inline h-3.5 w-3.5" />Add or change people</Link>}
      </div>
      {!reps ? <p className="py-10 text-center text-sm text-white/40">Loading…</p> : reps.length === 0 ? (
        <div className="rounded-2xl border border-white/10 p-8 text-center" style={card}>
          <p className="text-sm text-white/70">No one works leads yet.</p>
          <p className="mt-1 text-xs text-white/45">Give someone a sales position, or tick "Also works own leads", in Team & Access.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {reps.map((r) => {
            const url = r.slug ? `${window.location.origin}/meet/${r.slug}` : null;
            return (
              <div key={r.id} className="rounded-2xl border border-white/10 p-4" style={card}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{r.full_name || r.email}</p>
                    <p className="truncate text-[11px] text-white/50">{r.title || positionName(r.position, scope.firmType)}{r.status !== "active" ? ` · ${r.status === "invited" ? "invited, not set up" : r.status === "paused" ? "paused" : "not invited"}` : ""}</p></div>
                  <span className="shrink-0 text-[10px] text-white/40">{r.lastIn ? `Signed in ${new Date(r.lastIn).toLocaleDateString()}` : "No sign-ins"}</span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {[["Calls", r.dials], ["Booked", r.booked], ["Held", r.held]].map(([l, v]) => (
                    <div key={l as string} className="rounded-lg bg-white/[0.04] py-2"><p className="text-base font-bold text-white">{v as number}</p><p className="text-[10px] text-white/45">{l} · 7 days</p></div>
                  ))}
                </div>
                <div className="mt-3 space-y-1.5 text-[11px]">
                  <Row icon={CalendarDays} label="Booking link" value={url} onCopy={url ? () => copy(url) : undefined} empty="Made when they sign in" />
                  <Row icon={Video} label="Meeting room" value={r.meeting_room_url || null} onCopy={r.meeting_room_url ? () => copy(r.meeting_room_url!) : undefined} empty="Not set" />
                  <Row icon={Phone} label="Licensed states" value={r.states || null} empty="Not set" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Row({ icon: I, label, value, onCopy, empty }: { icon: any; label: string; value: string | null; onCopy?: () => void; empty: string }) {
  return (
    <div className="flex items-center gap-2">
      <I className="h-3.5 w-3.5 shrink-0 text-white/35" /><span className="w-24 shrink-0 text-white/45">{label}</span>
      <span className={`min-w-0 flex-1 truncate ${value ? "text-white/80" : "text-white/35"}`}>{value || empty}</span>
      {value && /^https?:/.test(value) && <a href={value} target="_blank" rel="noreferrer" className="text-white/40 hover:text-white" aria-label={`Open ${label}`}><ExternalLink className="h-3.5 w-3.5" /></a>}
      {onCopy && <button onClick={onCopy} className="text-white/40 hover:text-white" aria-label={`Copy ${label}`}><Copy className="h-3.5 w-3.5" /></button>}
    </div>
  );
}
