import { useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2, Search, ShieldCheck, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import MeetingMessagesList from "@/components/employee/MeetingMessagesList";
import {
  VAULT_OUTCOMES, VAULT_TYPES, filterVault, loadVault, loadVaultDetail, outcomeLabel, vaultCsv, type VaultOutcome, type VaultRow,
} from "@/lib/meetingVault";

/**
 * Meeting Vault (admin only): every sales meeting ever, whatever happened to it or to the lead afterwards.
 * Filters and the open meeting live in the URL so a link from a lead card lands on the right record.
 */
const selectCls = "h-10 rounded-md border border-white/12 bg-[hsl(222,40%,9%)] px-2 text-sm text-white";
const TONE: Record<VaultOutcome, string> = {
  won: "text-emerald-300 bg-emerald-400/10", lost: "text-red-300 bg-red-400/10", another_meeting: "text-sky-300 bg-sky-400/10",
  held: "text-emerald-200 bg-emerald-400/5", no_show: "text-amber-300 bg-amber-400/10", rescheduled: "text-amber-200 bg-amber-400/5",
  cancelled: "text-white/60 bg-white/5", upcoming: "text-sky-200 bg-sky-400/5", not_logged: "text-white/60 bg-white/5",
};
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const typeLabel = (t: string) => VAULT_TYPES.find((x) => x.key === t)?.label || t;
const PAGE = 100;

export default function AdminMeetingVault() {
  const { isAdmin, roles, rolesLoaded } = useWorkspace();
  const allowed = isAdmin || roles.some((r) => r.role === "admin" || r.role === "operator");
  const [sp, setSp] = useSearchParams();
  const [shown, setShown] = useState(PAGE);
  const get = (k: string) => sp.get(k) || "";
  const set = (k: string, v: string) => { setShown(PAGE); setSp((prev) => { const n = new URLSearchParams(prev); if (v && v !== "all") n.set(k, v); else n.delete(k); return n; }, { replace: true }); };

  const { data, isLoading, error } = useQuery({ queryKey: ["meeting-vault"], queryFn: loadVault, enabled: allowed, staleTime: 60_000 });
  const rows = data?.rows || [];
  const filter = { q: get("q"), from: get("from"), to: get("to"), rep: get("rep"), type: get("type"), outcome: get("outcome"), state: get("state") };
  const list = useMemo(() => filterVault(rows, filter), [rows, filter.q, filter.from, filter.to, filter.rep, filter.type, filter.outcome, filter.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const states = useMemo(() => Array.from(new Set(rows.map((r) => r.state.toUpperCase()).filter(Boolean))).sort(), [rows]);
  const hasFilter = Object.values(filter).some(Boolean);
  const openId = get("m");

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob(["\ufeff" + vaultCsv(list)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `meeting-vault-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  if (rolesLoaded && !allowed) return <div className="p-8 text-center text-white/60">The Meeting Vault is for admins only.</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><ShieldCheck className="h-6 w-6 text-[hsl(var(--nl-sky))]" />Meeting Vault</h1>
          <p className="mt-1 text-sm text-white/65">Every sales meeting ever — cancelled, moved and no-shows too, removed salesmen and released leads included. Nothing here is ever erased.</p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={!list.length} data-testid="vault-export"><Download className="mr-1.5 h-4 w-4" />Export CSV ({list.length})</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/12 bg-[hsl(222,40%,8%)] p-3">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
          <Input value={filter.q} onChange={(e) => set("q", e.target.value)} placeholder="Search firm, person, email or phone…" className="pl-9" aria-label="Search meetings" />
        </div>
        <label className="flex items-center gap-1.5 text-xs text-white/65">From
          <input type="date" value={filter.from} onChange={(e) => set("from", e.target.value)} className={selectCls} aria-label="From date" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-white/65">To
          <input type="date" value={filter.to} onChange={(e) => set("to", e.target.value)} className={selectCls} aria-label="To date" />
        </label>
        <select className={selectCls} value={filter.rep || "all"} onChange={(e) => set("rep", e.target.value)} aria-label="Salesman">
          <option value="all">All salesmen</option>
          {(data?.reps || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select className={selectCls} value={filter.type || "all"} onChange={(e) => set("type", e.target.value)} aria-label="Meeting type">
          <option value="all">All types</option>
          {VAULT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <select className={selectCls} value={filter.outcome || "all"} onChange={(e) => set("outcome", e.target.value)} aria-label="Outcome">
          <option value="all">All outcomes</option>
          {VAULT_OUTCOMES.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
        <select className={selectCls} value={filter.state || "all"} onChange={(e) => set("state", e.target.value)} aria-label="State">
          <option value="all">All states</option>
          {states.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {hasFilter && <Button size="sm" variant="ghost" onClick={() => { setShown(PAGE); setSp(openId ? { m: openId } : {}, { replace: true }); }}><X className="mr-1 h-3.5 w-3.5" />Clear</Button>}
      </div>

      {isLoading ? <div className="flex items-center gap-2 p-8 text-sm text-white/60"><Loader2 className="h-4 w-4 animate-spin" />Loading every meeting…</div>
        : error ? <div className="rounded-2xl border border-red-400/30 bg-red-400/5 p-4 text-sm text-red-200">Couldn't load the vault: {(error as Error).message}</div>
        : !list.length ? <div className="rounded-2xl border border-white/12 bg-[hsl(222,40%,8%)] p-8 text-center text-sm text-white/60">{rows.length ? "No meetings match these filters." : "No sales meetings yet. Every meeting booked from now on is kept here for good."}</div>
        : (
          <div className="overflow-x-auto rounded-2xl border border-white/12 bg-[hsl(222,40%,8%)]">
            <table className="w-full min-w-[860px] text-sm" data-testid="vault-table">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-white/55">
                  {["When", "Firm & contact", "Salesman", "Type", "Outcome", "State", ""].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {list.slice(0, shown).map((r) => (
                  <tr key={r.id} onClick={() => set("m", r.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") set("m", r.id); }}
                    className="cursor-pointer border-t border-white/8 text-white/90 hover:bg-white/[0.04] focus:bg-white/[0.06] focus:outline-none" data-testid="vault-row">
                    <td className="whitespace-nowrap px-3 py-2.5 text-white/80">{when(r.starts_at)}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-white">{r.firm}</div>
                      <div className="text-xs text-white/60">{[r.person, r.email, r.phone].filter(Boolean).join(" · ") || "—"}</div>
                    </td>
                    <td className="px-3 py-2.5">{r.rep}</td>
                    <td className="px-3 py-2.5">{typeLabel(r.type)}{r.reschedules ? <span className="ml-1 text-[10px] text-white/50">moved ×{r.reschedules}</span> : null}</td>
                    <td className="px-3 py-2.5"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${TONE[r.outcome]}`}>{outcomeLabel(r.outcome)}</span></td>
                    <td className="px-3 py-2.5 text-white/75">{r.state || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-[11px] text-white/55">
                      {r.has_recording && <Video className="mr-1.5 inline h-3.5 w-3.5 text-sky-300" aria-label="Has a recording" />}
                      {r.lead_released ? <span className="rounded bg-purple-400/10 px-1.5 py-0.5 font-semibold text-purple-200">Lead released</span> : !r.lead_id ? "No lead" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length > shown && (
              <div className="border-t border-white/8 p-3 text-center">
                <Button size="sm" variant="outline" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more of {list.length}</Button>
              </div>
            )}
          </div>
        )}

      <Sheet open={!!openId} onOpenChange={(o) => { if (!o) set("m", ""); }}>
        <SheetContent side="right" className="w-full overflow-y-auto border-white/10 bg-[hsl(222,45%,7%)] text-white sm:max-w-2xl">
          <SheetHeader><SheetTitle className="text-white">Meeting record</SheetTitle></SheetHeader>
          {openId && <VaultDetailView id={openId} row={rows.find((r) => r.id === openId) || null} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <h3 className="mb-2 text-xs font-semibold text-white">{title}</h3>
      {children}
    </section>
  );
}
function Pairs({ rows, empty }: { rows: { q: string; a: React.ReactNode }[]; empty: string }) {
  const use = rows.filter((r) => r.a != null && r.a !== "");
  if (!use.length) return <p className="text-xs text-white/45">{empty}</p>;
  return (
    <dl className="grid grid-cols-[minmax(110px,160px)_1fr] gap-x-3 gap-y-1 text-xs">
      {use.map((r, i) => (<div key={i} className="contents"><dt className="text-white/50">{r.q}</dt><dd className="break-words text-white/90">{r.a}</dd></div>))}
    </dl>
  );
}
const ext = (href: string, label: string) => <a href={href} target="_blank" rel="noreferrer" className="break-all text-sky-300 underline underline-offset-2">{label}</a>;
const pretty = (k: string) => String(k || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const usd = (n: any) => (n == null || n === "" || !Number(n) ? null : `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);

function VaultDetailView({ id, row }: { id: string; row: VaultRow | null }) {
  const { data: d, isLoading, error } = useQuery({ queryKey: ["meeting-vault-detail", id], queryFn: () => loadVaultDetail(id) });
  if (isLoading) return <div className="flex items-center gap-2 py-6 text-sm text-white/60"><Loader2 className="h-4 w-4 animate-spin" />Loading the record…</div>;
  if (error || !d) return <p className="py-6 text-sm text-red-200">This meeting could not be found.</p>;
  const e = d.event, l = d.lead, deal = d.deal, m = e.metadata || {};
  const outcome = d.outcomes[d.outcomes.length - 1] || null;
  return (
    <div className="mt-3 space-y-3" data-testid="vault-detail">
      <div>
        <p className="text-lg font-bold text-white">{l?.business_name || m.business_name || e.title || "Meeting"}</p>
        <p className="text-xs text-white/60">{when(e.starts_at)} · {pretty(e.meeting_kind || "manual")}{row ? ` · ${outcomeLabel(row.outcome)}` : ""}</p>
        {l?.released_at && <p className="mt-1 inline-block rounded bg-purple-400/10 px-2 py-0.5 text-[11px] font-semibold text-purple-200">Lead released {new Date(l.released_at).toLocaleDateString()} — history kept</p>}
      </div>

      <Block title="Firm & contact">
        <Pairs empty="No contact details." rows={[
          { q: "Firm", a: l?.business_name || m.business_name }, { q: "Contact", a: l?.owner_name || m.customer_name },
          { q: "Email", a: l?.email || m.email }, { q: "Phone", a: l?.owner_direct_phone || l?.phone || m.phone },
          { q: "City / state", a: [l?.city, l?.state].filter(Boolean).join(", ") }, { q: "Firm type", a: l?.niche }, { q: "CRD", a: l?.crd },
          { q: "Others invited", a: d.attendees.map((a: any) => [a.name, a.email].filter(Boolean).join(" ")).join(", ") },
        ]} />
      </Block>

      <Block title="Meeting">
        <Pairs empty="—" rows={[
          { q: "Booked by", a: d.bookedBy }, { q: "Held by", a: d.heldBy }, { q: "Booked on", a: when(e.created_at) },
          { q: "Time", a: `${when(e.starts_at)}${e.ends_at ? ` – ${new Date(e.ends_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : ""}` },
          { q: "Status", a: pretty(e.attendance || "pending") }, { q: "Times moved", a: e.reschedule_count ? String(e.reschedule_count) : "" },
          { q: "Zoom meeting id", a: e.zoom_meeting_id },
          { q: "Zoom join link", a: e.zoom_join_url ? ext(e.zoom_join_url, e.zoom_join_url) : "" },
          { q: "Zoom host link", a: e.zoom_start_url ? ext(e.zoom_start_url, "Open as host") : "" },
          { q: "Recording", a: d.recordings.length ? d.recordings.map((r: any) => (
              <span key={r.id} className="mr-2 inline-block">
                {r.zoom_share_url ? ext(r.zoom_share_url, r.title || "Zoom recording") : <Link to="/admin/recordings" className="text-sky-300 underline underline-offset-2">{r.title || "In Recordings"}</Link>}
                {r.zoom_share_password ? ` (passcode ${r.zoom_share_password})` : ""}{r.duration_minutes ? ` · ${r.duration_minutes} min` : ""}
              </span>)) : "" },
          { q: "Notes", a: e.notes },
        ]} />
      </Block>

      <Block title="Outcome, notes & objections">
        <Pairs empty="No outcome was logged for this meeting." rows={outcome ? [
          { q: "Result", a: pretty(outcome.result || outcome.attendance || "") }, { q: "Attendance", a: pretty(outcome.attendance || "") },
          { q: "Lost reason", a: [outcome.primary_lost_reason, ...((outcome.lost_reasons || []) as string[]).filter((x) => x !== outcome.primary_lost_reason)].filter(Boolean).map(pretty).join(", ") },
          { q: "Next step", a: pretty(outcome.next_step || "") }, { q: "Moved because", a: outcome.reschedule_reason },
          { q: "Notes", a: outcome.notes }, { q: "Logged", a: when(outcome.logged_at) },
        ] : []} />
        {d.objections.length > 0 && (
          <p className="mt-2 text-xs text-white/80"><span className="text-white/50">Objections on this lead: </span>
            {d.objections.map((o: any) => `${pretty(o.objection_category)}${o.meeting_kind ? ` (${o.meeting_kind})` : ""}`).join(", ")}</p>
        )}
      </Block>

      <Block title="Form 1 · booking answers"><Pairs empty="No booking answers on file for this meeting." rows={d.form1} /></Block>
      <Block title="Form 2 · closing prep">
        <Pairs empty="Form 2 was never filled in for this lead." rows={d.form2} />
        {d.numbers && <p className="mt-2 text-xs text-white/70"><span className="text-white/50">Discovery numbers: </span>
          {[["Goal revenue", usd(d.numbers.goal_revenue)], ["Current revenue", usd(d.numbers.current_revenue)], ["Goal clients", d.numbers.goal_clients], ["Current clients", d.numbers.current_clients], ["Their number", usd(d.numbers.their_number)]]
            .filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${v}`).join(" · ") || "—"}</p>}
      </Block>

      <Block title="Deal">
        <Pairs empty="No deal was opened for this lead." rows={deal ? [
          { q: "Deal", a: <Link to={`/admin/deals/${deal.id}`} className="text-sky-300 underline underline-offset-2">{deal.deal_name || "Open deal"}</Link> },
          { q: "Status", a: pretty(deal.status || "") }, { q: "Package", a: pretty(deal.package || "") },
          { q: "Setup amount", a: usd(deal.initial_fee) }, { q: "Monthly", a: usd(deal.recurring_fee) }, { q: "Deal value", a: usd(deal.deal_value) },
          { q: "Pay & Sign", a: pretty(deal.pay_sign_status || "") }, { q: "Won on", a: deal.paid_signed_at ? when(deal.paid_signed_at) : "" },
          { q: "Lost on", a: deal.lost_at ? `${when(deal.lost_at)}${deal.lost_reason ? ` · ${pretty(deal.lost_reason)}` : ""}` : "" },
        ] : []} />
      </Block>

      <MeetingMessagesList eventId={e.id} />

      <Block title="Lead timeline">
        {!d.timeline.length ? <p className="text-xs text-white/45">Nothing else is recorded for this lead.</p> : (
          <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1" data-testid="vault-timeline">
            {d.timeline.map((t, i) => (
              <li key={i} className="border-t border-white/5 pt-1.5 text-xs">
                <div className="flex items-baseline gap-2">
                  <span className="font-medium text-white/90">{t.title}</span>
                  <span className="ml-auto whitespace-nowrap text-[10px] text-white/45">{when(t.at)}</span>
                </div>
                {(t.detail || t.who) && <div className="text-[11px] text-white/55 break-words">{[t.who, t.detail].filter(Boolean).join(" · ")}</div>}
              </li>
            ))}
          </ul>
        )}
      </Block>
    </div>
  );
}
