import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ShieldCheck, FileCheck2, Archive, ScrollText, Clock, UserCheck, AlertTriangle, CheckCircle2, Circle, Megaphone, Globe, MessageSquare, Share2, Mail, FileText, Plus, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFirm } from "./FirmLayout";
import { card, db, inputCls, NotReady } from "./firmUi";

// Marketing approval log (Dec 14 2026): table firm_marketing_approvals; deletes blocked (5-year retention).
const RULES: Record<string, { name: string; body: string }[]> = {
  ria: [{ name: "SEC Marketing Rule 206(4)-1", body: "Testimonials, endorsements, ratings and performance need disclosures and oversight." }, { name: "Form ADV / CRS", body: "Marketing must match how the firm says it works and gets paid." }, { name: "Books & records 204-2", body: "Keep every advertisement for five years." }],
  advisor: [{ name: "FINRA Rule 2210", body: "Principal approval before retail communications go out." }, { name: "FINRA 3110 supervision", body: "Review of correspondence and outside messages." }, { name: "SEC 17a-4", body: "Archive business messages, including texts." }],
  hybrid: [{ name: "FINRA Rule 2210", body: "Broker-dealer approval for anything about brokerage products." }, { name: "SEC Marketing Rule", body: "Advisory side: testimonials, performance, ratings." }, { name: "Two reviewers", body: "A page can be both; both sides must approve." }],
  insurance: [{ name: "State advertising rules", body: "NAIC model rules adopted by each state: no misleading benefit claims." }, { name: "TCPA and DNC", body: "Consent before automated calls and texts; honor opt-outs." }, { name: "CMS (Medicare)", body: "Medicare marketing needs CMS-compliant disclaimers and timing." }],
};
const CHANNELS = [{ k: "social", l: "Social post", i: Share2 }, { k: "ad", l: "Ad", i: Megaphone }, { k: "website", l: "Website / landing page", i: Globe }, { k: "email", l: "Email", i: Mail }, { k: "text", l: "Text message", i: MessageSquare }, { k: "print", l: "Print / seminar", i: FileText }, { k: "other", l: "Other", i: FileText }];
const STATUS: Record<string, { l: string; tone: string }> = {
  draft: { l: "Draft", tone: "white" }, in_review: { l: "In review", tone: "amber" }, changes_requested: { l: "Changes requested", tone: "red" },
  approved: { l: "Approved", tone: "green" }, published: { l: "Published", tone: "green" }, rejected: { l: "Rejected", tone: "red" },
};
const STEPS = ["Drafted", "Submitted", "Compliance review", "Approved", "Published & archived"];
interface Approval { id: string; title: string; channel: string; link: string | null; submitted_by: string | null; submitted_at: string; status: string; reviewer: string | null; approved_at: string | null; bd_reviewer: string | null; bd_approved_at: string | null; published_at: string | null; archived: boolean; notes: string | null }
const day = (d?: string | null) => d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

export default function FirmCompliance() {
  const { firm } = useFirm();
  const isHybrid = firm.firm_type === "hybrid";
  const rules = RULES[firm.firm_type || "ria"] || RULES.ria;
  const tone = (t: string) => t === "green" ? "text-emerald-300 bg-emerald-500/10 border-emerald-500/30" : t === "red" ? "text-red-300 bg-red-500/10 border-red-500/30" : t === "amber" ? "text-amber-300 bg-amber-500/10 border-amber-500/30" : "text-white/60 bg-white/5 border-white/15";
  const [rows, setRows] = useState<Approval[]>([]);
  const [missing, setMissing] = useState(false);
  const [setup, setSetup] = useState<{ cco: string; archiver: string; bd: string; days: string }>({ cco: "", archiver: "", bd: "", days: "" });
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: "", channel: "social", link: "", submitted_by: "", notes: "" });
  const [filter, setFilter] = useState("all");

  const load = useCallback(async () => {
    const [a, d] = await Promise.all([
      db.from("firm_marketing_approvals").select("*").eq("client_id", firm.id).order("submitted_at", { ascending: false }),
      db.from("activation_drafts").select("form_data").eq("client_id", firm.id).eq("draft_name", "firm-form-4").maybeSingle(),
    ]);
    setMissing(!!a.error && /does not exist|schema cache/i.test(a.error.message || ""));
    setRows(a.data || []);
    const f = d.data?.form_data?.firm4 || {};
    setSetup({ cco: f.compliance_name || "", archiver: f.archiving_vendor || "", bd: f.broker_dealer || "", days: f.approval_days || "" });
  }, [firm.id]);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!draft.title.trim()) return toast.error("Name the item first.");
    const { error } = await db.from("firm_marketing_approvals").insert({ client_id: firm.id, ...draft, link: draft.link || null, notes: draft.notes || null, status: "in_review" });
    if (error) return toast.error(error.message);
    setDraft({ title: "", channel: "social", link: "", submitted_by: "", notes: "" }); setAdding(false); load();
  };
  const update = async (id: string, patch: Partial<Approval>) => {
    const { error } = await db.from("firm_marketing_approvals").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };
  const now = () => new Date().toISOString();
  const needsBd = (r: Approval) => isHybrid && !r.bd_approved_at;
  const exportCsv = () => {
    const head = ["Title", "Channel", "Link", "Submitted by", "Submitted", "Status", "Compliance reviewer", "Approved", ...(isHybrid ? ["Broker-dealer reviewer", "BD approved"] : []), "Published", "Archived", "Notes"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = rows.map((r) => [r.title, r.channel, r.link, r.submitted_by, day(r.submitted_at), STATUS[r.status]?.l, r.reviewer, day(r.approved_at), ...(isHybrid ? [r.bd_reviewer, day(r.bd_approved_at)] : []), day(r.published_at), r.archived ? "Yes" : "No", r.notes].map(esc).join(","));
    const url = URL.createObjectURL(new Blob([[head.map(esc).join(","), ...lines].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `${firm.business_name || "firm"} marketing approval log.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const waiting = rows.filter((r) => r.status === "in_review" || r.status === "changes_requested").length;
  const approvedMonth = rows.filter((r) => r.approved_at && new Date(r.approved_at) >= monthStart).length;
  const reviewed = rows.filter((r) => r.approved_at);
  const avgDays = reviewed.length ? (reviewed.reduce((t, r) => t + (new Date(r.approved_at!).getTime() - new Date(r.submitted_at).getTime()), 0) / reviewed.length / 864e5).toFixed(1) : "—";
  const archived = rows.filter((r) => r.archived).length;
  const shown = rows.filter((r) => filter === "all" || (filter === "open" ? ["in_review", "changes_requested", "draft"].includes(r.status) : ["approved", "published"].includes(r.status)));

  return (
    <div className="mx-auto max-w-6xl">
      <div className={`${card} relative overflow-hidden p-6 mb-6`}>
        <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full blur-3xl" style={{ background: "hsla(152,80%,45%,.18)" }} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl flex items-center justify-center" style={{ background: "hsla(152,80%,45%,.15)", boxShadow: "inset 0 0 0 1px hsla(152,80%,55%,.35)" }}>
              <ShieldCheck className="h-6 w-6 text-emerald-300" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Compliance Center</h1>
              <p className="text-sm text-white/55 mt-1 max-w-2xl">Every post, ad, page and message gets logged: who approved it, when, and whether it's archived. Records can't be deleted (5-year rule).</p>
            </div>
          </div>
          {!missing && <div className="flex gap-2">
            <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={exportCsv} disabled={!rows.length}><Download className="h-3.5 w-3.5 mr-1" /> Export log</Button>
            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-500" onClick={() => setAdding((x) => !x)}><Plus className="h-3.5 w-3.5 mr-1" /> Submit for review</Button>
          </div>}
        </div>
      </div>

      {missing ? <NotReady /> : <>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-6">
        {[{ l: "Waiting for review", v: waiting, i: Clock }, { l: "Approved this month", v: approvedMonth, i: FileCheck2 }, { l: "Avg. review time (days)", v: avgDays, i: UserCheck }, { l: "Archived items", v: archived, i: Archive }].map((s, i) => (
          <motion.div key={s.l} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className={`${card} p-4`}>
            <div className="flex items-center justify-between"><p className="text-[11px] font-bold uppercase tracking-wider text-white/50">{s.l}</p><s.i className="h-4 w-4 text-white/30" /></div>
            <p className="mt-2 text-2xl font-bold text-white">{s.v}</p>
          </motion.div>
        ))}
      </div>

      {adding && (
        <div className={`${card} p-5 mb-4`}>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3">Submit for review</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input className={inputCls} placeholder="What is it? e.g. LinkedIn post · market update" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <select className={`rounded-md border px-3 py-2 text-sm ${inputCls}`} value={draft.channel} onChange={(e) => setDraft({ ...draft, channel: e.target.value })}>{CHANNELS.map((c) => <option key={c.k} value={c.k} className="bg-[hsl(220,35%,12%)]">{c.l}</option>)}</select>
            <Input className={inputCls} placeholder="Link to the draft (optional)" value={draft.link} onChange={(e) => setDraft({ ...draft, link: e.target.value })} />
            <Input className={inputCls} placeholder="Submitted by" value={draft.submitted_by} onChange={(e) => setDraft({ ...draft, submitted_by: e.target.value })} />
            <Input className={`${inputCls} sm:col-span-2`} placeholder="Notes for the reviewer (optional)" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          </div>
          <div className="mt-3 flex justify-end gap-2"><Button size="sm" variant="ghost" className="text-white/60" onClick={() => setAdding(false)}>Cancel</Button><Button size="sm" className="bg-emerald-600 hover:bg-emerald-500" onClick={add}>Submit</Button></div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${card} p-5 lg:col-span-2`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-white/60">Approval log</p>
            <div className="flex gap-1">{[["all", "All"], ["open", "Open"], ["done", "Approved"]].map(([k, l]) => <button key={k} onClick={() => setFilter(k)} className={`rounded-full border px-2.5 py-1 text-[11px] ${filter === k ? "border-emerald-400/50 bg-emerald-500/10 text-white" : "border-white/10 text-white/50"}`}>{l}</button>)}</div>
          </div>
          {!shown.length ? <p className="py-8 text-center text-sm text-white/45">{rows.length ? "Nothing here." : "No items yet. Submit the first post, ad or page for review."}</p> : (
            <div className="space-y-2">
              {shown.map((r) => { const ch = CHANNELS.find((c) => c.k === r.channel) || CHANNELS[6]; const st = STATUS[r.status] || STATUS.draft; return (
                <div key={r.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <div className="flex items-center gap-3">
                    <ch.i className="h-4 w-4 text-white/45 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-white truncate">{r.link ? <a href={r.link} target="_blank" rel="noreferrer" className="hover:underline">{r.title}</a> : r.title}</p>
                      <p className="text-[11px] text-white/40">{ch.l} · {r.submitted_by || "—"} · {day(r.submitted_at)}{r.approved_at && ` · approved ${day(r.approved_at)} by ${r.reviewer || "—"}`}{r.bd_approved_at && ` · BD ${day(r.bd_approved_at)}`}</p>
                    </div>
                    <span className={`text-[10px] font-semibold rounded-full border px-2 py-0.5 ${tone(st.tone)}`}>{st.l}</span>
                  </div>
                  {r.notes && <p className="mt-1.5 pl-7 text-[11px] text-white/50">{r.notes}</p>}
                  <div className="mt-2 flex flex-wrap gap-1.5 pl-7">
                    {["in_review", "changes_requested", "draft"].includes(r.status) && <>
                      <button className="rounded-md border border-emerald-500/30 px-2 py-0.5 text-[11px] text-emerald-300" onClick={() => update(r.id, { status: "approved", approved_at: now(), reviewer: setup.cco || "Compliance" })}>Approve{setup.cco ? ` as ${setup.cco}` : ""}</button>
                      <button className="rounded-md border border-red-500/30 px-2 py-0.5 text-[11px] text-red-300" onClick={() => update(r.id, { status: "changes_requested" })}>Request changes</button>
                    </>}
                    {r.status === "changes_requested" && <button className="rounded-md border border-white/15 px-2 py-0.5 text-[11px] text-white/70" onClick={() => update(r.id, { status: "in_review" })}>Resubmit</button>}
                    {needsBd(r) && r.status !== "rejected" && <button className="rounded-md border border-sky-500/30 px-2 py-0.5 text-[11px] text-sky-300" onClick={() => update(r.id, { bd_approved_at: now(), bd_reviewer: setup.bd || "Broker-dealer" })}>Broker-dealer approved</button>}
                    {r.status === "approved" && <button disabled={needsBd(r)} title={needsBd(r) ? "Needs broker-dealer approval first" : ""} className="rounded-md border border-white/15 px-2 py-0.5 text-[11px] text-white/70 disabled:opacity-40" onClick={() => update(r.id, { status: "published", published_at: now() })}>Mark published</button>}
                    {["approved", "published"].includes(r.status) && <button className={`rounded-md border px-2 py-0.5 text-[11px] ${r.archived ? "border-emerald-500/30 text-emerald-300" : "border-white/15 text-white/70"}`} onClick={() => update(r.id, { archived: !r.archived })}>{r.archived ? "✓ Archived" : "Mark archived"}</button>}
                  </div>
                </div>
              ); })}
            </div>
          )}
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mt-6 mb-3">How an item moves</p>
          <div className="flex flex-wrap items-center gap-2">
            {(isHybrid ? [...STEPS.slice(0, 3), "Broker-dealer review", ...STEPS.slice(3)] : STEPS).map((s, i, arr) => (
              <div key={s} className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/75">
                  {i < arr.length - 2 ? <Circle className="h-3 w-3 text-white/35" /> : <CheckCircle2 className="h-3 w-3 text-emerald-300" />} {s}
                </span>
                {i < arr.length - 1 && <span className="text-white/20">→</span>}
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div className={`${card} p-5`}>
            <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3 flex items-center gap-2"><UserCheck className="h-3.5 w-3.5" /> Who reviews</p>
            {[["Compliance officer", setup.cco], ...(isHybrid || firm.firm_type === "advisor" ? [["Broker-dealer", setup.bd]] : []), ["Archiving", setup.archiver], ["Typical review time", setup.days && `${setup.days} days`]].map(([l, v]) => (
              <div key={l} className="flex justify-between gap-3 py-1 text-sm"><span className="text-white/50">{l}</span><span className={v ? "text-white" : "text-amber-300/80"}>{v || "Not set"}</span></div>
            ))}
            <p className="mt-2 text-[11px] text-white/40">Set in Form 4 · Business & compliance.</p>
          </div>
          <div className={`${card} p-5`}>
            <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3 flex items-center gap-2"><ScrollText className="h-3.5 w-3.5" /> Rules that apply to you</p>
            <ul className="space-y-3">
              {rules.map((r) => <li key={r.name}><p className="text-sm font-semibold text-white">{r.name}</p><p className="text-[11px] text-white/50 leading-5">{r.body}</p></li>)}
            </ul>
          </div>
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4 flex gap-3">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-100/80 leading-5">Your compliance officer stays the decision-maker. This log records approvals; your archiving vendor still captures the messages themselves.</p>
          </div>
        </div>
      </div>
      </>}
    </div>
  );
}
