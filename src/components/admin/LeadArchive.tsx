import { useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import MeetingMessagesList from "@/components/employee/MeetingMessagesList";
import { archiveCsv, filterArchive, loadArchive, loadArchiveDetail, outcomeLabel } from "@/lib/meetingVault";

/**
 * Lead archive (admin only, a tab of the Meeting Vault): every released lead with everything that was ever done on it.
 * Archived leads appear in no working list; this is the one place to look them up. Filters and the open lead live in the URL.
 */
const selectCls = "h-10 rounded-md border border-white/12 bg-[hsl(222,40%,9%)] px-2 text-sm text-white";
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const pretty = (k: string) => String(k || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const usd = (n: any) => (n == null || n === "" || !Number(n) ? null : `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
const PAGE = 100;

export function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <h3 className="mb-2 text-xs font-semibold text-white">{title}</h3>
      {children}
    </section>
  );
}
export function Pairs({ rows, empty }: { rows: { q: string; a: React.ReactNode }[]; empty: string }) {
  const use = rows.filter((r) => r.a != null && r.a !== "");
  if (!use.length) return <p className="text-xs text-white/45">{empty}</p>;
  return (
    <dl className="grid grid-cols-[minmax(110px,160px)_1fr] gap-x-3 gap-y-1 text-xs">
      {use.map((r, i) => (<div key={i} className="contents"><dt className="text-white/50">{r.q}</dt><dd className="break-words text-white/90">{r.a}</dd></div>))}
    </dl>
  );
}
export function Timeline({ items }: { items: { at: string; title: string; detail?: string | null; who?: string | null }[] }) {
  if (!items.length) return <p className="text-xs text-white/45">Nothing else is recorded for this lead.</p>;
  return (
    <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1" data-testid="vault-timeline">
      {items.map((t, i) => (
        <li key={i} className="border-t border-white/5 pt-1.5 text-xs">
          <div className="flex items-baseline gap-2">
            <span className="font-medium text-white/90">{t.title}</span>
            <span className="ml-auto whitespace-nowrap text-[10px] text-white/45">{when(t.at)}</span>
          </div>
          {(t.detail || t.who) && <div className="break-words text-[11px] text-white/55">{[t.who, t.detail].filter(Boolean).join(" · ")}</div>}
        </li>
      ))}
    </ul>
  );
}

export default function LeadArchive({ enabled }: { enabled: boolean }) {
  const [sp, setSp] = useSearchParams();
  const [shown, setShown] = useState(PAGE);
  const get = (k: string) => sp.get(k) || "";
  const set = (k: string, v: string) => { setShown(PAGE); setSp((prev) => { const n = new URLSearchParams(prev); if (v && v !== "all") n.set(k, v); else n.delete(k); return n; }, { replace: true }); };
  const { data, isLoading, error } = useQuery({ queryKey: ["lead-archive"], queryFn: loadArchive, enabled, staleTime: 60_000 });
  const rows = data?.rows || [];
  const filter = { q: get("q"), from: get("from"), to: get("to"), rep: get("rep"), state: get("state"), met: get("met") };
  const list = useMemo(() => filterArchive(rows, filter), [rows, filter.q, filter.from, filter.to, filter.rep, filter.state, filter.met]); // eslint-disable-line react-hooks/exhaustive-deps
  const states = useMemo(() => Array.from(new Set(rows.map((r) => r.state.toUpperCase()).filter(Boolean))).sort(), [rows]);
  const hasFilter = Object.values(filter).some(Boolean);
  const openId = get("lead");

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob(["\ufeff" + archiveCsv(list)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `lead-archive-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  return (
    <div className="space-y-4" data-testid="lead-archive">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-white/65">Leads that ended and were released. They are in nobody's Dialer, lists or pipeline any more — their full history is kept here and still counts in Statistics.</p>
        <Button variant="outline" onClick={exportCsv} disabled={!list.length} data-testid="archive-export"><Download className="mr-1.5 h-4 w-4" />Export CSV ({list.length})</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/12 bg-[hsl(222,40%,8%)] p-3">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
          <Input value={filter.q} onChange={(e) => set("q", e.target.value)} placeholder="Search firm, person, email or phone…" className="pl-9" aria-label="Search archived leads" />
        </div>
        <label className="flex items-center gap-1.5 text-xs text-white/65">Released from
          <input type="date" value={filter.from} onChange={(e) => set("from", e.target.value)} className={selectCls} aria-label="Released from" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-white/65">to
          <input type="date" value={filter.to} onChange={(e) => set("to", e.target.value)} className={selectCls} aria-label="Released to" />
        </label>
        <select className={selectCls} value={filter.rep || "all"} onChange={(e) => set("rep", e.target.value)} aria-label="Last salesman">
          <option value="all">All salesmen</option>
          {(data?.reps || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select className={selectCls} value={filter.met || "all"} onChange={(e) => set("met", e.target.value)} aria-label="Had a meeting">
          <option value="all">Met or not</option>
          <option value="yes">Had a meeting</option>
          <option value="no">Never met</option>
        </select>
        <select className={selectCls} value={filter.state || "all"} onChange={(e) => set("state", e.target.value)} aria-label="State">
          <option value="all">All states</option>
          {states.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {hasFilter && <Button size="sm" variant="ghost" onClick={() => { setShown(PAGE); setSp({ tab: "archive" }, { replace: true }); }}><X className="mr-1 h-3.5 w-3.5" />Clear</Button>}
      </div>

      {isLoading ? <div className="flex items-center gap-2 p-8 text-sm text-white/60"><Loader2 className="h-4 w-4 animate-spin" />Loading the archive…</div>
        : error ? <div className="rounded-2xl border border-red-400/30 bg-red-400/5 p-4 text-sm text-red-200">Couldn't load the archive: {(error as Error).message}</div>
        : !list.length ? <div className="rounded-2xl border border-white/12 bg-[hsl(222,40%,8%)] p-8 text-center text-sm text-white/60">{rows.length ? "No archived leads match these filters." : "The archive is empty. A lead lands here when it is released after being worked."}</div>
        : (
          <div className="overflow-x-auto rounded-2xl border border-white/12 bg-[hsl(222,40%,8%)]">
            <table className="w-full min-w-[900px] text-sm" data-testid="archive-table">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-white/55">
                  {["Released", "Firm & contact", "Last salesman", "Why it ended", "Work done", "Last meeting", "State"].map((h) => <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {list.slice(0, shown).map((r) => (
                  <tr key={r.id} onClick={() => set("lead", r.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") set("lead", r.id); }}
                    className="cursor-pointer border-t border-white/8 text-white/90 hover:bg-white/[0.04] focus:bg-white/[0.06] focus:outline-none" data-testid="archive-row">
                    <td className="whitespace-nowrap px-3 py-2.5 text-white/80">{day(r.released_at)}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-white">{r.firm}</div>
                      <div className="text-xs text-white/60">{[r.person, r.email, r.phone].filter(Boolean).join(" · ") || "—"}</div>
                    </td>
                    <td className="px-3 py-2.5">{r.rep}</td>
                    <td className="max-w-[220px] px-3 py-2.5 text-xs text-white/75">{r.reason}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-white/75">
                      {[[r.calls, "calls"], [r.texts, "texts"], [r.linkedin, "LinkedIn"], [r.emails, "emails"], [r.meetings, "meetings"]].filter(([n]) => Number(n) > 0).map(([n, l]) => `${n} ${l}`).join(" · ") || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-white/75">{r.last_meeting ? `${outcomeLabel(r.last_meeting)} · ${day(r.last_meeting_at)}` : "Never met"}</td>
                    <td className="px-3 py-2.5 text-white/75">{r.state || "—"}</td>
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

      <Sheet open={!!openId} onOpenChange={(o) => { if (!o) set("lead", ""); }}>
        <SheetContent side="right" className="w-full overflow-y-auto border-white/10 bg-[hsl(222,45%,7%)] text-white sm:max-w-2xl">
          <SheetHeader><SheetTitle className="text-white">Archived lead</SheetTitle></SheetHeader>
          {openId && <ArchiveDetailView id={openId} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ArchiveDetailView({ id }: { id: string }) {
  const { data: d, isLoading, error } = useQuery({ queryKey: ["lead-archive-detail", id], queryFn: () => loadArchiveDetail(id) });
  if (isLoading) return <div className="flex items-center gap-2 py-6 text-sm text-white/60"><Loader2 className="h-4 w-4 animate-spin" />Loading the history…</div>;
  if (error || !d) return <p className="py-6 text-sm text-red-200">This lead could not be found.</p>;
  const l = d.lead, deal = d.deal;
  return (
    <div className="mt-3 space-y-3" data-testid="archive-detail">
      <div>
        <p className="text-lg font-bold text-white">{l.business_name || "Lead"}</p>
        <p className="mt-1 inline-block rounded bg-purple-400/10 px-2 py-0.5 text-[11px] font-semibold text-purple-200">
          {l.released_at ? `Released ${day(l.released_at)} — history kept` : "Still active — not archived"}
        </p>
      </div>

      <Block title="Firm & contact">
        <Pairs empty="No contact details." rows={[
          { q: "Firm", a: l.business_name }, { q: "Contact", a: l.owner_name }, { q: "Email", a: l.email },
          { q: "Phone", a: l.owner_direct_phone || l.phone }, { q: "City / state", a: [l.city, l.state].filter(Boolean).join(", ") },
          { q: "Firm type", a: l.niche }, { q: "CRD", a: l.crd }, { q: "Pulled", a: day(l.created_at) },
          { q: "Why it ended", a: l.closed_out_reason }, { q: "Stage when released", a: pretty(l.pipeline_stage || "cold") },
          { q: "Salesman's notes", a: l.customer_notes || l.notes },
        ]} />
      </Block>

      <Block title={`Meetings (${d.meetings.length})`}>
        {!d.meetings.length ? <p className="text-xs text-white/45">This lead never had a sales meeting.</p> : (
          <ul className="space-y-1.5">
            {d.meetings.map((m) => (
              <li key={m.id} className="border-t border-white/5 pt-1.5 text-xs first:border-0 first:pt-0">
                <Link to={`/admin/meeting-vault?m=${m.id}`} className="font-medium text-sky-300 underline underline-offset-2">{pretty(m.kind || "meeting")} · {when(m.starts_at)}</Link>
                <span className="text-white/75"> — {outcomeLabel(m.outcome)} · {m.rep}</span>
                {(m.lost_reason || m.notes) && <div className="break-words text-[11px] text-white/55">{[m.lost_reason ? `Reason: ${pretty(m.lost_reason)}` : null, m.notes].filter(Boolean).join(" · ")}</div>}
              </li>
            ))}
          </ul>
        )}
        {d.objections.length > 0 && (
          <p className="mt-2 text-xs text-white/80"><span className="text-white/50">Objections: </span>
            {d.objections.map((o: any) => `${pretty(o.objection_category)}${o.meeting_kind ? ` (${o.meeting_kind})` : ""}`).join(", ")}</p>
        )}
      </Block>

      <Block title="Discovery Meeting (1) · booking answers"><Pairs empty="No booking answers on file for this lead." rows={d.form1} /></Block>
      <Block title="Onboarding Prep (2)"><Pairs empty="Onboarding Prep (2) was never filled in for this lead." rows={d.form2} /></Block>

      <Block title="Deal">
        <Pairs empty="No deal was opened for this lead." rows={deal ? [
          { q: "Deal", a: <Link to={`/admin/deals/${deal.id}`} className="text-sky-300 underline underline-offset-2">{deal.deal_name || "Open deal"}</Link> },
          { q: "Status", a: pretty(deal.status || "") }, { q: "Package", a: pretty(deal.package || "") },
          { q: "Setup amount", a: usd(deal.initial_fee) }, { q: "Monthly", a: usd(deal.recurring_fee) }, { q: "Deal value", a: usd(deal.deal_value) },
          { q: "Lost on", a: deal.lost_at ? `${when(deal.lost_at)}${deal.lost_reason ? ` · ${pretty(deal.lost_reason)}` : ""}` : "" },
        ] : []} />
      </Block>

      <MeetingMessagesList leadId={l.id} />

      <Block title="Full history · calls, texts, LinkedIn, emails, meetings"><Timeline items={d.timeline} /></Block>
    </div>
  );
}
