// Lead file (Dec 30 2026, Niko): everything stored about one lead in one place — the lead-scraping data (why now,
// signals, firm facts, every contact the pull sent), the notes, and every form filled for the lead (booking page,
// intake, setup…). Shown in the lead's profile from the leads list and the pipeline (CustomerProfilePanel) and in the
// dialer's quick sheet. Read-only; nothing here is invented — a fact the lead doesn't have isn't shown.
import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { signalDetail, type SignalDetail } from "@/lib/signalDetail";
import { AUDIENCE_KEY } from "@/lib/firmForms";

const db = supabase as any;

interface Sub { id: string; created_at: string; answers: Record<string, any> | null; form_id: string; fill_method?: string | null }
interface Sig { type?: string; line?: string; label?: string; date?: string; source?: string; tier?: string }

const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${Math.round(n / 1e6)}M` : `$${n.toLocaleString()}`);
const words = (k: string) => k.replace(/_/g, " ").replace(/\bpct\b/, "%").replace(/\baum\b/i, "AUM").replace(/^./, (c) => c.toUpperCase());
function show(k: string, v: unknown): string | null {
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return null;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return /aum|account_size/.test(k) ? money(v) : /pct/.test(k) ? `${v > 0 ? "+" : ""}${Math.round(v)}%` : v.toLocaleString();
  if (Array.isArray(v)) return v.map((x) => (typeof x === "object" ? Object.values(x || {}).filter(Boolean).join(" · ") : String(x))).join(", ");
  if (typeof v === "object") return Object.entries(v as Record<string, unknown>).map(([a, b]) => `${words(a)}: ${show(a, b) ?? "—"}`).join(" · ");
  return String(v);
}
const dateText = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

function Section({ title, count, open: start = true, children }: { title: string; count?: number; open?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(start);
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03]">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] font-semibold text-white">
        {open ? <ChevronDown className="h-4 w-4 text-white/50" /> : <ChevronRight className="h-4 w-4 text-white/50" />}
        {title}{count != null && <span className="text-[11px] font-normal text-white/45">· {count}</span>}
      </button>
      {open && <div className="space-y-1.5 border-t border-white/10 px-3 py-2.5 text-[12.5px] text-white/80">{children}</div>}
    </div>
  );
}
const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="grid grid-cols-[9.5rem_1fr] gap-2"><span className="text-white/45">{k}</span><span className="whitespace-pre-wrap break-words">{v}</span></div>
);

export function LeadDossier({ leadId, sections = "all", showNotes = true }: { leadId: string | null; sections?: "all" | "forms"; showNotes?: boolean }) {
  const [lead, setLead] = useState<any>(null);
  const [raw, setRaw] = useState<Record<string, any> | null>(null);
  const [sigs, setSigs] = useState<Sig[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  useEffect(() => {
    setLead(null); setRaw(null); setSigs([]); setSubs([]);
    if (!leadId) return;
    let live = true;
    (async () => {
      const [{ data: l }, { data: s }] = await Promise.all([
        db.from("nl_bdr_leads").select("*").eq("id", leadId).maybeSingle(),
        db.from("firm_form_submissions").select("id, created_at, answers, form_id, fill_method").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(50),
      ]);
      if (!live) return;
      setLead(l || null);
      const rows = (s || []) as Sub[];
      setSubs(rows);
      const ids = [...new Set(rows.map((r) => r.form_id))];
      if (ids.length) {
        const { data: f } = await db.from("firm_forms").select("id, title").in("id", ids);
        if (live) setTitles(Object.fromEntries(((f || []) as { id: string; title: string }[]).map((x) => [x.id, x.title])));
      }
      if (l?.signal_pool_id) {
        const { data: p } = await db.from("firm_lead_pool").select("data, signals").eq("id", l.signal_pool_id).maybeSingle();
        if (!live) return;
        setRaw(p?.data && typeof p.data === "object" ? p.data : null);
        setSigs(Array.isArray(p?.signals) ? [...p.signals].sort((a: Sig, b: Sig) => String(b.date || "").localeCompare(String(a.date || ""))) : []);
      }
    })().catch(() => {});
    return () => { live = false; };
  }, [leadId]);

  if (!leadId) return null;
  const sd: SignalDetail | null = raw ? signalDetail(raw) : null;
  const firmRows = sd?.firm ? Object.entries(sd.firm).map(([k, v]) => [words(k), show(k, v)] as const).filter((r): r is readonly [string, string] => !!r[1]) : [];
  const otherRaw = raw ? Object.entries(raw).filter(([k]) => !["firm_detail", "contacts"].includes(k)).map(([k, v]) => [words(k), show(k, v)] as const).filter((r): r is readonly [string, string] => !!r[1]) : [];
  const notes = [lead?.customer_notes, lead?.notes].filter((x) => typeof x === "string" && x.trim());
  const forms = (
    <Section title="Form answers" count={subs.length}>
      {!subs.length && <p className="text-white/45">No forms filled for this lead yet. Forms filled on the booking page, in the dialer or from Forms show up here.</p>}
      {subs.map((s) => {
        const ans = Object.entries(s.answers || {}).filter(([k, v]) => k !== AUDIENCE_KEY && v && typeof v === "object" && "q" in v) as [string, { q: string; a: unknown }][];
        const who = (s.answers as any)?.[AUDIENCE_KEY]?.a;
        return (
          <details key={s.id} className="rounded-lg border border-white/10 px-2.5 py-1.5" open={subs.length <= 2}>
            <summary className="cursor-pointer text-white">{titles[s.form_id] || "Form"} <span className="text-white/45">· {dateText(s.created_at)}{who ? ` · ${who}` : ""}{s.fill_method ? ` · ${String(s.fill_method).replace(/_/g, " ")}` : ""}</span></summary>
            <div className="mt-1.5 space-y-1">{ans.length ? ans.map(([k, x]) => <Row key={k} k={x.q} v={show(k, x.a) || "—"} />) : <p className="text-white/45">No answers saved.</p>}</div>
          </details>
        );
      })}
    </Section>
  );
  if (sections === "forms") return <div className="space-y-2">{forms}</div>;
  return (
    <div className="space-y-2">
      <p className="text-[11px] uppercase tracking-wide text-white/40">Lead file · everything we have on this lead</p>
      {(lead?.why_now || sigs.length > 0) && (
        <Section title="Why now (from the lead research)" count={sigs.length || undefined}>
          {sigs.length ? sigs.map((g, i) => (
            <p key={i}>{g.line || [g.label, g.date && dateText(g.date)].filter(Boolean).join(" · ")}{g.tier ? <span className="text-white/40"> · tier {g.tier}</span> : null}</p>
          )) : <p className="whitespace-pre-wrap">{lead?.why_now}</p>}
        </Section>
      )}
      {firmRows.length > 0 && <Section title="Firm facts" count={firmRows.length} open={false}>{firmRows.map(([k, v]) => <Row key={k} k={k} v={v} />)}</Section>}
      {sd && sd.contacts.length > 0 && (
        <Section title="People at the firm" count={sd.contacts.length} open={false}>
          {sd.contacts.map((c, i) => (
            <div key={i} className="rounded-lg border border-white/10 px-2.5 py-1.5">
              <p className="font-medium text-white">{c.full_name}{c.title ? <span className="font-normal text-white/55"> · {c.title}</span> : null}{c.is_owner ? <span className="text-amber-200/80"> · owner</span> : null}</p>
              {Object.entries(c).filter(([k]) => !["full_name", "title", "is_owner"].includes(k)).map(([k, v]) => { const t = show(k, v); return t ? <Row key={k} k={words(k)} v={t} /> : null; })}
            </div>
          ))}
        </Section>
      )}
      {otherRaw.length > 0 && <Section title="Other research data" count={otherRaw.length} open={false}>{otherRaw.map(([k, v]) => <Row key={k} k={k} v={v} />)}</Section>}
      {showNotes && <Section title="Notes" count={notes.length}>
        {notes.length ? notes.map((n, i) => <p key={i} className="whitespace-pre-wrap">{n}</p>) : <p className="text-white/45">No notes yet.</p>}
      </Section>}
      {forms}
    </div>
  );
}

export default LeadDossier;
