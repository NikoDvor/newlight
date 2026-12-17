import { ExampleRows } from "@/components/ui/ExampleRows";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileText, Film, Search, Users } from "lucide-react";
import type { ClientHistory, HistMeeting, InteractionKind } from "@/lib/clientHistory";
import { meetingKindLabel, resultLabel } from "@/lib/clientHistory";
import { LogMeeting, MeetingEditor } from "@/components/clients/ClientMeetingLog";

/** Complete client profile (Dec 10 2026): journey, every form, every meeting, every interaction. */
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";
const h2 = "text-[11px] font-semibold uppercase tracking-wider text-white/50 mb-3";
const when = (s: string | null) => (s ? new Date(s).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—");
const pretty = (k: string | null) => (k ? k.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "");

export function ClientJourney({ h }: { h: ClientHistory }) {
  const j = h.journey;
  const steps: [string, string | null][] = [
    ["First touch", j.firstTouch], ["Discovery Meeting (1) booked", j.firstBooked], ["Discovery held", j.discoveryHeld], ["Onboarding Prep (2)", j.closePrep],
    ["Pay & Sign sent", j.paySignSent], ["Signed & paid", j.paidSigned], ["Live · Activation Meeting (4)", j.live],
  ];
  const t = j.touchesBeforeBooking;
  return (
    <div className={card}>
      <p className={h2}>Journey</p>
      <ol className="flex flex-wrap gap-y-3">
        {steps.map(([label, at], i) => (
          <li key={label} className="flex items-center">
            <div className={`rounded-lg border px-2.5 py-1.5 ${at ? "border-emerald-400/30 bg-emerald-400/[0.06]" : "border-white/10 bg-white/[0.02]"}`}>
              <p className="text-[10px] uppercase tracking-wide text-white/45">{label}</p>
              <p className={`text-xs ${at ? "text-white" : "text-white/35"}`}>{at ? day(at) : "—"}</p>
            </div>
            {i < steps.length - 1 && <ChevronRight className="h-3.5 w-3.5 text-white/25 mx-1" />}
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
        <Stat k="Days from first touch to signed" v={j.daysToClose != null ? String(j.daysToClose) : "—"} />
        <Stat k="Touches before booking" v={String(t.calls + t.texts + t.linkedin + t.emails)} sub={`${t.calls} calls · ${t.texts} texts · ${t.linkedin} LinkedIn · ${t.emails} emails`} />
        <Stat k="Meetings to close" v={String(j.salesMeetings.total)} sub={`${j.salesMeetings.held} held · ${j.salesMeetings.noShows} no-show · ${j.salesMeetings.rescheduled} rescheduled${j.salesMeetings.cancelled ? ` · ${j.salesMeetings.cancelled} cancelled` : ""}`} />
        <Stat k="Onboarding / service meetings" v={`${j.onboardingMeetings.total} / ${j.serviceMeetings.total}`}
          sub={`${j.serviceMeetings.held} service held${j.serviceMeetings.next ? ` · next ${day(j.serviceMeetings.next)}` : j.serviceMeetings.last ? ` · last ${day(j.serviceMeetings.last)}` : ""}`} />
      </div>
      <p className="text-xs text-white/55 mt-3">Vault: {h.vault.notes} meeting notes · {h.vault.files} files · {h.vault.openIssues} open issue{h.vault.openIssues === 1 ? "" : "s"} · {h.vault.openHomework} open homework</p>
      {h.objections.length > 0 && (
        <p className="text-xs text-white/55 mt-3">Objections raised: {Array.from(new Set(h.objections.map((o) => pretty(o.category)))).join(", ")}</p>
      )}
    </div>
  );
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <p className="text-[10px] uppercase tracking-wide text-white/45">{k}</p>
      <p className="text-lg font-semibold text-white tabular-nums">{v}</p>
      {sub && <p className="text-[11px] text-white/45">{sub}</p>}
    </div>
  );
}

export function ClientForms({ h }: { h: ClientHistory }) {
  const [open, setOpen] = useState<Record<number, boolean>>({ 0: true });
  return (
    <div className={card}>
      <p className={h2}>Forms · every answer</p>
      <div className="space-y-2">
        {h.forms.map((f, i) => (
          <div key={i} className="rounded-xl border border-white/10">
            <button type="button" onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))} className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left">
              <span className="text-sm text-white flex items-center gap-1.5"><FileText className="h-3.5 w-3.5 text-white/45" />{f.label}</span>
              <span className="flex items-center gap-2 text-xs text-white/45">{f.at ? when(f.at) : f.note || "—"}{open[i] ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</span>
            </button>
            {open[i] && (
              <div className="px-3 pb-3">
                {f.rows.length === 0 ? <p className="text-xs text-white/45">{f.note || "Nothing recorded."}</p> : (
                  <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-2">
                    {f.rows.map((r, k) => (
                      <div key={k} className={r.a.length > 80 ? "sm:col-span-2" : ""}>
                        <dt className="text-[11px] text-white/45">{r.q}</dt>
                        <dd className="text-sm text-white/90 whitespace-pre-wrap break-words">{r.a}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const ATT_TONE: Record<string, string> = { attended: "text-emerald-300", showed: "text-emerald-300", no_show: "text-red-300", rescheduled: "text-amber-300", cancelled: "text-white/40" };

function MeetingList({ title, rows, edit }: { title: string; rows: HistMeeting[]; edit?: { clientId: string; onChange: () => void } }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  return (
    <div className={card}>
      <p className={h2}>{title} · {rows.length}</p>
      {rows.length === 0 ? <ExampleRows note="None yet. They list like this:" rows={[{ primary: title.startsWith("Service") ? "Service meeting · weekly review" : title.startsWith("Onboarding") ? "Activation Meeting (4)" : "Discovery Meeting (1)", secondary: "With Dana Lee · Jordan Sunia", meta: "Attended" }]} /> : (
        <ul className="divide-y divide-white/5 max-h-96 overflow-y-auto">
          {rows.map((m) => {
            const past = Date.parse(m.starts_at) <= Date.now();
            const isOpen = openId === m.id;
            return (
              <li key={m.id} className="py-2">
                <button type="button" onClick={() => setOpenId(isOpen ? null : m.id)} className="w-full text-left flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="text-sm text-white block truncate">{meetingKindLabel(m.kind)}{m.external ? " · off our Zoom" : ""}</span>
                    <span className="text-[11px] text-white/45 flex items-center gap-2 flex-wrap">
                      {when(m.starts_at)}{m.owner ? ` · ${m.loggedBy ? "attended by " : ""}${m.owner}` : ""}{m.series ? " · recurring" : ""}
                      {m.attendees.length > 0 && <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" />{m.attendees.join(", ")}</span>}
                      {m.recording && <span className="inline-flex items-center gap-1"><Film className="h-3 w-3" />recording</span>}
                    </span>
                  </span>
                  <span className={`text-xs shrink-0 ${ATT_TONE[m.attendance || ""] || "text-white/50"}`}>
                    {m.attendance ? pretty(m.attendance) : past ? "No outcome yet" : "Upcoming"}{m.result ? ` · ${resultLabel(m.kind, m.result)}` : ""}
                  </span>
                </button>
                {isOpen && (
                  <div className="mt-2 space-y-1 text-xs text-white/70 pl-1">
                    <p>Booked {when(m.created_at)}{m.reschedules ? ` · moved ${m.reschedules}×` : ""}</p>
                    {m.next_step && <p>Next step: {pretty(m.next_step)}</p>}
                    {m.lost && <p className="text-red-300/80">Lost reason: {pretty(m.lost)}</p>}
                    {m.outcome_notes && <p className="whitespace-pre-wrap">Outcome notes: {m.outcome_notes}</p>}
                    {m.notes && <p className="whitespace-pre-wrap">Meeting notes: {m.notes}</p>}
                    {m.transcript && <p className="text-white/50">Transcript on file — open Recordings to read it.</p>}
                    {!m.next_step && !m.lost && !m.outcome_notes && !m.notes && !m.transcript && <p className="text-white/40">No notes logged.</p>}
                    {edit && (editId === m.id
                      ? <MeetingEditor m={m} clientId={edit.clientId} onDone={() => { setEditId(null); edit.onChange(); }} />
                      : <button type="button" onClick={() => setEditId(m.id)} className="mt-1 px-2 py-1 rounded-md bg-white/10 text-white text-[11px] font-semibold hover:bg-white/15">Edit · notes, file, move, cancel</button>)}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** clientId + onChange turn on manual logging/editing (Dec 10 2026): log a meeting or call, move/cancel/end a series. */
export function ClientMeetings({ h, clientId, clientName, onChange }: { h: ClientHistory; clientId?: string; clientName?: string; onChange?: () => void }) {
  const edit = clientId && onChange ? { clientId, onChange } : undefined;
  return (
    <div className="space-y-3">
      {edit && <LogMeeting clientId={edit.clientId} clientName={clientName || "client"} onDone={edit.onChange} />}
      <div className="grid lg:grid-cols-3 gap-3">
        <MeetingList title="Sales meetings (to get signed)" rows={h.meetings.filter((m) => m.phase === "sales")} />
        <MeetingList title="Onboarding meetings" rows={h.meetings.filter((m) => m.phase === "onboarding")} edit={edit} />
        <MeetingList title="Service meetings & calls" rows={h.meetings.filter((m) => m.phase === "service").slice().reverse()} edit={edit} />
      </div>
    </div>
  );
}

const KINDS: { k: InteractionKind | "all"; l: string }[] = [
  { k: "all", l: "All" }, { k: "call", l: "Calls" }, { k: "text", l: "Texts" }, { k: "linkedin", l: "LinkedIn" }, { k: "email", l: "Emails" },
  { k: "meeting", l: "Meetings" }, { k: "outcome", l: "Outcomes" }, { k: "note", l: "Notes" }, { k: "objection", l: "Objections" },
  { k: "form", l: "Forms" }, { k: "document", l: "Documents" }, { k: "payment", l: "Payments" }, { k: "system", l: "Updates" },
];
const PAGE = 25;

export function ClientInteractions({ h }: { h: ClientHistory }) {
  const [kind, setKind] = useState<InteractionKind | "all">("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const counts = useMemo(() => { const c: Record<string, number> = {}; h.interactions.forEach((x) => { c[x.kind] = (c[x.kind] || 0) + 1; }); return c; }, [h]);
  const rows = useMemo(() => h.interactions.filter((x) => (kind === "all" || x.kind === kind)
    && (!q.trim() || `${x.title} ${x.detail || ""} ${x.who || ""}`.toLowerCase().includes(q.trim().toLowerCase()))), [h, kind, q]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
  return (
    <div className={card}>
      <p className={h2}>Every interaction · {h.interactions.length}</p>
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {KINDS.filter((x) => x.k === "all" || counts[x.k]).map((x) => (
          <button key={x.k} type="button" onClick={() => { setKind(x.k); setPage(0); }}
            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${kind === x.k ? "bg-white/15 text-white" : "bg-white/[0.04] text-white/55 hover:text-white"}`}>
            {x.l}{x.k !== "all" ? ` ${counts[x.k]}` : ""}
          </button>
        ))}
        <div className="relative ml-auto min-w-[180px]">
          <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-white/35" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search"
            className="w-full bg-white/5 border border-white/10 rounded-md pl-7 pr-2 py-1 text-xs text-white placeholder:text-white/30" />
        </div>
      </div>
      {rows.length === 0 ? (kind !== "all" || q ? <p className="text-sm text-white/45">Nothing logged for this filter.</p> : <ExampleRows note="Nothing logged yet. Every call, text, email, meeting and note shows here, newest first:" rows={[{ primary: "Call · Schedule callback", secondary: "Objection: too busy", meta: "Nov 20 · Niko Dvortcsak" }, { primary: "Text message", secondary: "Hi Dana — quick question about Summit's booking page…", meta: "Nov 21" }]} />) : (
        <ol className="relative border-l border-white/10 ml-1.5 space-y-2.5">
          {slice.map((x, i) => (
            <li key={i} className="pl-3 relative">
              <span className="absolute -left-[4.5px] top-1.5 h-2 w-2 rounded-full bg-white/30" />
              <div className="flex flex-wrap justify-between gap-x-3">
                <span className="text-sm text-white/90">{x.title}</span>
                <span className="text-[11px] text-white/40">{when(x.at)}{x.who ? ` · ${x.who}` : ""}</span>
              </div>
              {x.detail && <p className="text-xs text-white/55 whitespace-pre-wrap break-words">{x.detail}</p>}
            </li>
          ))}
        </ol>
      )}
      {rows.length > PAGE && (
        <div className="flex items-center justify-end gap-2 mt-3 text-[11px] text-white/50">
          <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-2 py-0.5 rounded bg-white/5 disabled:opacity-30">‹</button>
          <span>{page + 1} / {pages}</span>
          <button type="button" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} className="px-2 py-0.5 rounded bg-white/5 disabled:opacity-30">›</button>
        </div>
      )}
    </div>
  );
}
