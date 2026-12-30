import { getAccountScope } from "@/lib/accountScope";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Copy, KeyRound, Loader2, Radar, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SIGNAL_IMPORT_URL, TIER_LABEL, type SignalTier } from "@/lib/signalLeads";
import { DialingWeekToggles } from "./DialingWeekToggles";
import { ShortfallBanner } from "./ShortfallBanner";
import { PasteListPanel } from "./PasteListPanel";
import { PLATFORMS, platformLabel, type Platform } from "@/lib/signalSources";

/**
 * Signal leads (Dec 23 2026, Niko): the morning list from the account's own Claude + AdvizorPro, shown on Get Leads.
 * Waiting counts by tier, the last pull (and a missed-morning flag), "Pull more now" (next 25 or 50 into the dialer),
 * the waiting list with every column, and the import key for the Claude task. Data: firm_lead_pool (source 'signal'),
 * firm_signal_summary, firm_claim_signal_leads, firm_signal_new_key (migration 0088).
 */
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";
const TIERS: SignalTier[] = ["A", "B", "C", "best_fit", "match", "rested"];
const TIER_TONE: Record<string, string> = { A: "bg-red-500/20 text-red-200", B: "bg-amber-500/20 text-amber-200", C: "bg-sky-500/20 text-sky-200", best_fit: "bg-emerald-500/20 text-emerald-200", match: "bg-violet-500/20 text-violet-200", rested: "bg-white/10 text-white/70" };

interface PoolRow { id: string; origins?: string[] | null; list_kind: string | null; business_name: string | null; contact_name: string | null; title: string | null; city: string | null; state: string | null; tier: string | null; why_now: string | null; last_signal_at: string | null; fit_score: number | null; data: Record<string, any> | null; crd: string | null }
interface Summary { waiting: Record<string, number>; waiting_firms: number; waiting_candidates: number; in_dialer_today: number; closed_flags: number; key_set_at: string | null;
  last_pull: { created_at: string; received: number; added: number; stacked: number; moved_to_dialer: number; shortfall_reason: string | null; skipped: Record<string, number> } | null }

/** A weekday morning with no pull by 8 AM (account time) is flagged. */
export function missedMorning(lastPullIso: string | null | undefined, now = new Date(), tz = "America/Los_Angeles", dialingDays = [1, 2, 3, 4, 5]): boolean {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", hour12: false, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now).map((p) => [p.type, p.value]));
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  if (!dialingDays.includes(dow) || Number(parts.hour) < 8) return false;
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const last = lastPullIso ? new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(lastPullIso)) : null;
  return last !== today;
}

export function SignalLeadsPanel({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const navigate = useNavigate();
  const db = supabase as any;
  const [sum, setSum] = useState<Summary | null>(null);
  const [rows, setRows] = useState<PoolRow[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [list, setList] = useState<"all" | "firm" | "candidate">("all");
  const [tier, setTier] = useState<string>("all");
  const [st, setSt] = useState("");
  const [plat, setPlat] = useState<Platform | "all">("all");
  const [q, setQ] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [tz, setTz] = useState("America/Los_Angeles");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);

  const load = useCallback(async () => {
    const [s, p, c, r] = await Promise.all([
      db.rpc("firm_signal_summary", { p_client_id: clientId }),
      db.from("firm_lead_pool").select("id, origins, list_kind, business_name, contact_name, title, city, state, tier, why_now, last_signal_at, fit_score, data, crd")
        .eq("client_id", clientId).eq("source", "signal").eq("status", "new").is("assigned_to", null)
        .order("tier_rank", { ascending: true, nullsFirst: false }).order("last_signal_at", { ascending: false, nullsFirst: false }).limit(500),
      db.from("clients").select("timezone").eq("id", clientId).maybeSingle(),
      db.from("firm_recruiter_settings").select("dialing_days").eq("client_id", clientId).maybeSingle(),
    ]);
    if (s.error) toast.error(s.error.message);
    setSum(s.data || null); setRows(p.data || []);
    if (c.data?.timezone) setTz(c.data.timezone);
    if (r.data?.dialing_days) setDays(r.data.dialing_days);
  }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const pull = async (n: number) => {
    setBusy(n);
    const { data, error } = await db.rpc("firm_claim_signal_leads", { p_client_id: clientId, p_count: n });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`${data ?? 0} signal leads moved into the dialer`);
    load();
  };
  const makeKey = async () => {
    if (sum?.key_set_at && !window.confirm("Make a new import key? The old one stops working, so the Claude task must be updated.")) return;
    const { data, error } = await db.rpc("firm_signal_new_key", { p_client_id: clientId });
    if (error) { toast.error(error.message); return; }
    setNewKey(String(data)); load();
  };

  const states = useMemo(() => [...new Set(rows.map((r) => r.state).filter(Boolean))].sort() as string[], [rows]);
  const shown = rows.filter((r) => (plat === "all" || (r.origins?.length ? r.origins : ["advizorpro"]).includes(plat)) && (list === "all" || r.list_kind === list) && (tier === "all" || r.tier === tier) && (!st || r.state === st)
    && (!q.trim() || [r.business_name, r.contact_name, r.title, r.city, r.why_now].some((v) => (v || "").toLowerCase().includes(q.trim().toLowerCase()))));
  const waitingTotal = Object.values(sum?.waiting || {}).reduce((a, b) => a + b, 0);
  const missed = sum ? missedMorning(sum.last_pull?.created_at, new Date(), tz, days) : false;
  const sel = "rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-white";

  return (
    <div className="space-y-4">
      <ShortfallBanner clientId={clientId} />
      <div className={card}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="inline-flex items-center gap-2 text-lg font-semibold text-white"><Radar className="h-5 w-5" />Signal leads</h2>
            <p className="text-sm text-white/60">Firms that need to hire and advisors who may move, pulled each dialing morning. Each lead says why it's here.</p>
          </div>
          <button onClick={load} title="Refresh" className="rounded-lg p-1.5 text-white/40 hover:text-white"><RefreshCw className="h-4 w-4" /></button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          <Stat l="In dialer today" v={sum?.in_dialer_today ?? "…"} />
          <Stat l="Waiting" v={sum ? waitingTotal : "…"} />
          {TIERS.map((t) => <Stat key={t} l={TIER_LABEL[t]} v={sum?.waiting?.[t] ?? 0} />)}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {[25, 50].map((n) => (
            <button key={n} disabled={busy !== null || !waitingTotal} onClick={() => pull(n)} className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(211,96%,56%)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
              {busy === n && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Pull {n} more now</button>
          ))}
          <button onClick={() => navigate("/firm/my/dialer")} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75">Open the Dialer</button>
          <span className="text-[11px] text-white/45">{sum ? `${sum.waiting_firms} firms · ${sum.waiting_candidates} candidates waiting` : ""}</span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <DialingWeekToggles clientId={clientId} which="this" canEdit={canManage} />
          <DialingWeekToggles clientId={clientId} which="next" canEdit={canManage} />
        </div>
        <div className="mt-3 space-y-1 text-[12px]">
          {sum?.last_pull ? <p className="text-white/60">Last pull {new Date(sum.last_pull.created_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: tz })}: {sum.last_pull.received} received · {sum.last_pull.added} new · {sum.last_pull.stacked} stacked on existing · {sum.last_pull.moved_to_dialer} into the dialer
            {sum.last_pull.skipped?.do_not_contact ? ` · ${sum.last_pull.skipped.do_not_contact} do-not-contact skipped` : ""}</p>
            : <p className="text-white/45">No pull has arrived yet.</p>}
          {sum?.last_pull?.shortfall_reason && <p className="inline-flex items-center gap-1 text-amber-200"><AlertTriangle className="h-3.5 w-3.5" />{sum.last_pull.shortfall_reason}</p>}
          {missed && <p className="inline-flex items-center gap-1 text-amber-200"><AlertTriangle className="h-3.5 w-3.5" />This morning's list hasn't arrived.</p>}
          {!!sum?.closed_flags && <p className="text-white/70">{sum.closed_flags} lead{sum.closed_flags === 1 ? "" : "s"} you're working had their signal close (position filled, moved or firm gone). They're flagged in the dialer for you to decide.</p>}
        </div>
      </div>

      <PasteListPanel clientId={clientId} onImported={load} />

      {/* Dec 30 2026 (Niko): the import key is set-up plumbing NewLight handles; only staff managing the account see it
          (a new key would stop his nightly Claude task until the task is updated). */}
      {canManage && !!getAccountScope()?.asUserId && (
        <div className={card}>
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-white"><KeyRound className="h-4 w-4" />Connect the Claude pull</p>
          <p className="mt-1 text-[12px] text-white/55">The morning pull runs in this account's own Claude with its AdvizorPro connector and posts to the import link with this key. Only a fingerprint of the key is stored.</p>
          <p className="mt-2 text-[12px] text-white/70">Import link: <code className="rounded bg-black/30 px-1.5 py-0.5">{SIGNAL_IMPORT_URL}</code></p>
          <p className="mt-1 text-[12px] text-white/55">{sum?.key_set_at ? `Key made ${new Date(sum.key_set_at).toLocaleDateString()}.` : "No key yet."}</p>
          {newKey ? (
            <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-2 text-[12px] text-amber-100">
              Copy it now; it won't be shown again. <code className="ml-1 break-all rounded bg-black/30 px-1.5 py-0.5">{newKey}</code>
              <button onClick={() => { navigator.clipboard.writeText(newKey); toast.success("Copied"); }} className="ml-2 inline-flex items-center gap-1 underline"><Copy className="h-3 w-3" />Copy</button>
            </div>
          ) : <button onClick={makeKey} className="mt-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/5">{sum?.key_set_at ? "Make a new key" : "Make the import key"}</button>}
        </div>
      )}

      <div className={card}>
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm font-semibold text-white">Waiting list <span className="text-white/45">· {shown.length}</span></p>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className={`${sel} w-40`} />
          <select className={sel} value={plat} onChange={(e) => setPlat(e.target.value as any)}><option value="all">Every platform</option>{PLATFORMS.map((p) => <option key={p.k} value={p.k}>{p.l}</option>)}</select>
          <select className={sel} value={list} onChange={(e) => setList(e.target.value as any)}><option value="all">Firms and candidates</option><option value="firm">Hiring signals (firms)</option><option value="candidate">Candidate signals</option></select>
          <select className={sel} value={tier} onChange={(e) => setTier(e.target.value)}><option value="all">Any tier</option>{TIERS.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}</select>
          <select className={sel} value={st} onChange={(e) => setSt(e.target.value)}><option value="">Any state</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[900px] text-[12.5px]">
            <thead className="text-left text-[10.5px] uppercase tracking-wider text-white/45"><tr><th className="py-1.5 pr-2">Tier</th><th className="pr-2">Name</th><th className="pr-2">Where</th><th className="pr-2">Why now</th><th className="pr-2">Details</th><th className="pr-2">Fit</th></tr></thead>
            <tbody>
              {shown.slice(0, 300).map((r) => (
                <tr key={r.id} className="border-t border-white/[0.06] align-top">
                  <td className="py-2 pr-2"><span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${TIER_TONE[r.tier || ""] || "bg-white/10 text-white/70"}`}>{TIER_LABEL[(r.tier || "") as SignalTier] || "—"}</span></td>
                  <td className="py-2 pr-2"><p className="font-semibold text-white">{r.business_name}</p><p className="text-[11px] text-white/45">{[r.list_kind === "candidate" ? "Candidate" : "Firm", r.contact_name, r.title, r.crd ? `CRD ${r.crd}` : null].filter(Boolean).join(" · ")}</p>
                    <p className="mt-0.5 flex flex-wrap gap-1">{(r.origins?.length ? r.origins : ["advizorpro"]).map((o) => <span key={o} className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-white/65">{platformLabel(o)}</span>)}{(r.origins?.length || 0) > 1 && <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">on {r.origins!.length} platforms</span>}</p></td>
                  <td className="py-2 pr-2 text-white/70">{[r.city, r.state].filter(Boolean).join(", ") || "—"}</td>
                  <td className="py-2 pr-2 text-white/80">{(r.why_now || "").split("\n").map((l, i) => <p key={i} className={i ? "text-white/50" : ""}>{l}</p>)}</td>
                  <td className="py-2 pr-2 text-[11px] text-white/55">{Object.entries(r.data || {}).slice(0, 6).map(([k, v]) => <p key={k}><span className="text-white/35">{k.replace(/_/g, " ")}:</span> {String(v)}</p>)}</td>
                  <td className="py-2 pr-2 text-white/70">{r.fit_score ?? "—"}</td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={6} className="py-6 text-center text-white/45">Nothing waiting. New signal leads arrive with each morning pull.</td></tr>}
            </tbody>
          </table>
          {shown.length > 300 && <p className="mt-2 text-center text-[11px] text-white/40">Showing 300 of {shown.length}. Filter to narrow it.</p>}
        </div>
      </div>
    </div>
  );
}

function Stat({ l, v }: { l: string; v: number | string }) {
  return <div className="rounded-lg bg-white/[0.04] px-2.5 py-2"><p className="text-[10px] uppercase tracking-wider text-white/45">{l}</p><p className="text-lg font-bold tabular-nums text-white">{v}</p></div>;
}
