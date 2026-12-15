import { motion } from "framer-motion";
import { ShieldCheck, FileCheck2, Archive, ScrollText, Clock, UserCheck, AlertTriangle, CheckCircle2, Circle, Eye, Megaphone, Globe, MessageSquare, Share2 } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { card } from "./firmUi";

// Display only (Dec 14 2026): no data, no backend, no actions.
const RULES: Record<string, { name: string; body: string }[]> = {
  ria: [{ name: "SEC Marketing Rule 206(4)-1", body: "Testimonials, endorsements, ratings and performance need disclosures and oversight." }, { name: "Form ADV / CRS", body: "Marketing must match how the firm says it works and gets paid." }, { name: "Books & records 204-2", body: "Keep every advertisement for five years." }],
  advisor: [{ name: "FINRA Rule 2210", body: "Principal approval before retail communications go out." }, { name: "FINRA 3110 supervision", body: "Review of correspondence and outside messages." }, { name: "SEC 17a-4", body: "Archive business messages, including texts." }],
  hybrid: [{ name: "FINRA Rule 2210", body: "Broker-dealer approval for anything about brokerage products." }, { name: "SEC Marketing Rule", body: "Advisory side: testimonials, performance, ratings." }, { name: "Two reviewers", body: "A page can be both; both sides must approve." }],
  insurance: [{ name: "State advertising rules", body: "NAIC model rules adopted by each state: no misleading benefit claims." }, { name: "TCPA and DNC", body: "Consent before automated calls and texts; honor opt-outs." }, { name: "CMS (Medicare)", body: "Medicare marketing needs CMS-compliant disclaimers and timing." }],
};
const QUEUE = [
  { icon: Share2, t: "LinkedIn post · market update", who: "Marketing", st: "In review", tone: "amber" },
  { icon: Megaphone, t: "Google ad · retirement planning", who: "Ads", st: "Changes requested", tone: "red" },
  { icon: Globe, t: "Landing page · free plan review", who: "Website", st: "Approved", tone: "green" },
  { icon: MessageSquare, t: "Text reminder · meeting tomorrow", who: "Templates", st: "Approved", tone: "green" },
];
const STEPS = ["Drafted", "Submitted", "Compliance review", "Approved", "Published & archived"];

export default function FirmCompliance() {
  const { firm } = useFirm();
  const rules = RULES[firm.firm_type || "ria"] || RULES.ria;
  const tone = (t: string) => t === "green" ? "text-emerald-300 bg-emerald-500/10 border-emerald-500/30" : t === "red" ? "text-red-300 bg-red-500/10 border-red-500/30" : "text-amber-300 bg-amber-500/10 border-amber-500/30";

  return (
    <div className="mx-auto max-w-6xl">
      <div className={`${card} relative overflow-hidden p-6 mb-6`}>
        <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full blur-3xl" style={{ background: "hsla(152,80%,45%,.18)" }} />
        <div className="flex items-start gap-4">
          <div className="h-12 w-12 rounded-2xl flex items-center justify-center" style={{ background: "hsla(152,80%,45%,.15)", boxShadow: "inset 0 0 0 1px hsla(152,80%,55%,.35)" }}>
            <ShieldCheck className="h-6 w-6 text-emerald-300" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Compliance Center</h1>
            <p className="text-sm text-white/55 mt-1 max-w-2xl">Every post, ad, page and message waits for your approval before it goes out, and every approval is recorded and archived.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-6">
        {[{ l: "Waiting for review", i: Clock }, { l: "Approved this month", i: FileCheck2 }, { l: "Avg. review time", i: UserCheck }, { l: "Archived items", i: Archive }].map((s, i) => (
          <motion.div key={s.l} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className={`${card} p-4`}>
            <div className="flex items-center justify-between"><p className="text-[11px] font-bold uppercase tracking-wider text-white/50">{s.l}</p><s.i className="h-4 w-4 text-white/30" /></div>
            <p className="mt-2 text-2xl font-bold text-white">—</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`${card} p-5 lg:col-span-2`}>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-4">Approval queue</p>
          <div className="space-y-2">
            {QUEUE.map((q) => (
              <div key={q.t} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <q.icon className="h-4 w-4 text-white/45" />
                <div className="min-w-0 flex-1"><p className="text-sm text-white truncate">{q.t}</p><p className="text-[11px] text-white/40">{q.who}</p></div>
                <span className={`text-[10px] font-semibold rounded-full border px-2 py-0.5 ${tone(q.tone)}`}>{q.st}</span>
                <Eye className="h-4 w-4 text-white/25" />
              </div>
            ))}
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mt-6 mb-3">How an item moves</p>
          <div className="flex flex-wrap items-center gap-2">
            {STEPS.map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/75">
                  {i < 3 ? <Circle className="h-3 w-3 text-white/35" /> : <CheckCircle2 className="h-3 w-3 text-emerald-300" />} {s}
                </span>
                {i < STEPS.length - 1 && <span className="text-white/20">→</span>}
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div className={`${card} p-5`}>
            <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3 flex items-center gap-2"><ScrollText className="h-3.5 w-3.5" /> Rules that apply to you</p>
            <ul className="space-y-3">
              {rules.map((r) => <li key={r.name}><p className="text-sm font-semibold text-white">{r.name}</p><p className="text-[11px] text-white/50 leading-5">{r.body}</p></li>)}
            </ul>
          </div>
          <div className={`${card} p-5`}>
            <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3 flex items-center gap-2"><Archive className="h-3.5 w-3.5" /> Records</p>
            {["Approved content library", "Disclosures and disclaimers", "Reviewer log (who, what, when)", "Archive export for audits"].map((x) => (
              <p key={x} className="flex items-center gap-2 text-sm text-white/70 py-1"><CheckCircle2 className="h-4 w-4 text-emerald-300/80" /> {x}</p>
            ))}
          </div>
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4 flex gap-3">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-100/80 leading-5">Your compliance officer stays the decision-maker. This center organizes and records approvals; it doesn't replace your review.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
