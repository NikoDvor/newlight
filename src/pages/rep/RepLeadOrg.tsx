import { useEffect, useState } from "react";
import { MapPin, Target, PhoneCall, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useFirm } from "@/pages/firm/FirmLayout";
import { PageHeader, card, db } from "@/pages/firm/firmUi";
import { useActingUser } from "./repContext";
import { useRepWork, refillMyList } from "./repData";

/**
 * Salesman Lead Organization (Dec 15 2026), like NewLight's: my rules (set by the firm), my list by city, and how many
 * unclaimed leads match my rules so I can claim a batch.
 */
export default function RepLeadOrg() {
  const { firm } = useFirm();
  const acting = useActingUser();
  const w = useRepWork(firm.id, acting.id);
  const [open, setOpen] = useState<number | null>(null);
  const [n, setN] = useState(50);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (w.rules?.pull_size) setN(w.rules.pull_size); }, [w.rules?.pull_size]);
  useEffect(() => {
    let q = db.from("firm_lead_pool").select("id", { count: "exact", head: true }).eq("client_id", firm.id).is("assigned_to", null).eq("status", "new");
    if (w.rules?.cities?.length) q = q.in("city", w.rules.cities); else if (w.rules?.states?.length) q = q.in("state", w.rules.states);
    q.then(({ count }: any) => setOpen(count ?? 0));
  }, [firm.id, w.rules, w.leads.length]);

  const byCity = Object.values(w.leads.reduce((a: Record<string, { c: string; fresh: number; working: number; booked: number; other: number }>, l) => {
    const c = l.city || "Unknown"; const r = a[c] || (a[c] = { c, fresh: 0, working: 0, booked: 0, other: 0 });
    if (l.status === "new") r.fresh++; else if (["working", "callback"].includes(l.status)) r.working++; else if (l.status === "booked") r.booked++; else r.other++;
    return a;
  }, {})).sort((a, b) => (b.fresh + b.working + b.booked + b.other) - (a.fresh + a.working + a.booked + a.other));
  const max = Math.max(1, ...byCity.map((r) => r.fresh + r.working + r.booked + r.other));
  const claim = async () => {
    if (acting.readOnly) return toast.info("Preview only.");
    setBusy(true);
    try {
      const r = await refillMyList(firm.id, acting.id, w.rules, n);
      const got = r.claimed + r.pulled;
      toast[got ? "success" : "info"](got ? `${got} leads added to your list${r.pulled ? ` (${r.pulled} fresh from public registries)` : ""}` : r.note || "Your list is full, or nothing matches your rules right now.");
      w.reload();
    }
    catch (e: any) { toast.error(e.message || "Couldn't claim"); } finally { setBusy(false); }
  };
  const chips = (l: string[] | null | undefined) => (l?.length ? l.map((x) => <span key={x} className="mr-1 mb-1 inline-block rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/75">{x}</span>) : <span className="text-[12px] text-white/35">Any</span>);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader title="Lead Organization" sub="Your lead rules from the firm, your list by city, and claiming the next batch." />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className={`${card} p-5`}>
          <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60"><Target className="h-3.5 w-3.5" /> My rules</p>
          {w.rules ? (
            <div className="grid gap-3 sm:grid-cols-2 text-sm">
              <div><p className="text-[10px] uppercase tracking-wider text-white/40">Sources</p>{chips(w.rules.sources)}</div>
              <div><p className="text-[10px] uppercase tracking-wider text-white/40">States</p>{chips(w.rules.states)}</div>
              <div><p className="text-[10px] uppercase tracking-wider text-white/40">Cities</p>{chips(w.rules.cities)}</div>
              <div><p className="text-[10px] uppercase tracking-wider text-white/40">Specialties</p>{chips(w.rules.specialties)}</div>
              <div><p className="text-[10px] uppercase tracking-wider text-white/40">Dials / day</p><p className="text-white">{w.rules.daily_dials ?? "—"}</p></div>
              <div><p className="text-[10px] uppercase tracking-wider text-white/40">Meetings / week</p><p className="text-white">{w.rules.weekly_meetings ?? "—"}</p></div>
            </div>
          ) : <p className="text-sm text-white/50">{w.loaded ? "Your firm hasn't set your lead rules yet. You can still claim any unclaimed lead." : "Loading…"}</p>}
          <p className="mt-3 text-[11px] text-white/35">Your firm sets these. Ask your manager to change them.</p>
        </div>
        <div className={`${card} p-5`}>
          <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60"><PhoneCall className="h-3.5 w-3.5" /> Claim leads</p>
          <p className="text-3xl font-bold tabular-nums text-white">{open ?? "—"}</p>
          <p className="text-[12px] text-white/50">unclaimed leads match your rules. Your list also refills itself every weeknight at 4 AM Pacific.</p>
          <div className="mt-4 flex items-center gap-2">
            <input type="number" min={1} max={500} value={n} onChange={(e) => setN(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} className="w-24 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white" />
            <button onClick={claim} disabled={busy} className="rounded-lg bg-[hsl(152,62%,42%)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Filling…" : "Fill my list"}</button>
          </div>
          <Link to="/rep/lead-sourcing" className="mt-3 inline-flex items-center gap-1.5 text-xs text-[hsl(197,100%,68%)] hover:underline"><Search className="h-3 w-3" /> Pull new leads from public registries</Link>
        </div>
      </div>
      <div className={`${card} p-5`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/60"><MapPin className="h-3.5 w-3.5" /> My list by city · {w.leads.length}</p>
          <p className="flex gap-3 text-[10px] text-white/50">{[["Fresh", "hsl(214,85%,66%)"], ["Working", "hsl(38,95%,58%)"], ["Booked", "hsl(152,62%,50%)"], ["Done", "hsla(0,0%,100%,.25)"]].map(([l, c]) => <span key={l} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>)}</p>
        </div>
        {!byCity.length ? <p className="text-sm text-white/45">Your list is empty. Claim a batch above.</p> : byCity.slice(0, 15).map((r) => { const tot = r.fresh + r.working + r.booked + r.other; return (
          <div key={r.c} className="mb-1.5 grid grid-cols-[140px_1fr_70px] items-center gap-3 text-xs">
            <span className="truncate text-white/80">{r.c}</span>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.05]" style={{ width: `${Math.max(4, (tot / max) * 100)}%` }}>
              {[[r.fresh, "hsl(214,85%,66%)"], [r.working, "hsl(38,95%,58%)"], [r.booked, "hsl(152,62%,50%)"], [r.other, "hsla(0,0%,100%,.25)"]].map(([v, c], i) => <div key={i} style={{ width: `${((v as number) / tot) * 100}%`, background: c as string }} />)}
            </div>
            <span className="text-right tabular-nums text-white/55">{r.fresh} fresh</span>
          </div>
        ); })}
      </div>
    </div>
  );
}
