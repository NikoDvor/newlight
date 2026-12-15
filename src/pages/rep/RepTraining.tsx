import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Circle, GraduationCap, ChevronDown } from "lucide-react";
import { useFirm } from "@/pages/firm/FirmLayout";
import { PageHeader, card } from "@/pages/firm/firmUi";
import { usePlaybook } from "@/pages/firm/firmPlaybookHook";
import { profileFields, fill } from "@/lib/firmPlaybook";
import { useActingUser } from "./repContext";

/**
 * Salesman Training Center (Dec 15 2026), like NewLight's Academy but for one firm: how the firm works (from its
 * playbook), the call flow, the calling rules a salesman must follow, the daily rhythm, and practice. Progress is
 * kept on this device. Calling rules here are general guidance; the firm's compliance officer has the final word.
 */
const KEY = "nl-rep-training";

export default function RepTraining() {
  const { firm, words } = useFirm();
  const acting = useActingUser();
  const { pb } = usePlaybook(firm.id, firm.firm_type);
  const ins = firm.firm_type === "insurance";
  const [done, setDone] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } });
  const [open, setOpen] = useState<string | null>("firm");
  const toggle = (k: string) => { const n = { ...done, [`${firm.id}:${k}`]: !done[`${firm.id}:${k}`] }; setDone(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* storage off */ } };
  const vals = { ...pb.profile, "Your name": (acting.rep?.name || "").split(" ")[0] };
  const fields = profileFields(firm.firm_type as any).filter((f) => (pb.profile[f.k] || "").trim());

  const MODULES: { k: string; t: string; body: React.ReactNode }[] = [
    { k: "firm", t: `1 · How ${pb.profile["Firm name"] || "the firm"} works`, body: (
      <div className="space-y-2">
        {fields.length ? fields.map((f) => <p key={f.k} className="text-sm text-white/80"><span className="text-white/45">{f.k}: </span>{pb.profile[f.k]}</p>)
          : <p className="text-sm text-white/50">Your firm is still filling in its company details.</p>}
        <p className="text-[12px] text-white/45">Know these cold. Prospects ask "how are you paid?" early; answer plainly, the way it's written here.</p>
      </div>
    ) },
    { k: "flow", t: "2 · The call, step by step", body: (
      <ol className="space-y-2">{pb.steps.map((s, i) => <li key={s.k} className="text-sm text-white/80"><b className="text-white">{i + 1}. {s.label}.</b> <span className="text-white/65">{fill(s.text, vals).slice(0, 220)}{s.text.length > 220 ? "…" : ""}</span></li>)}
        <li><Link to="/rep/playbook" className="text-xs text-[hsl(197,100%,68%)] hover:underline">Read the full script</Link></li></ol>
    ) },
    { k: "rules", t: "3 · Calling rules you must follow", body: (
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-white/80">
        <li>Call only 8 AM – 9 PM in the prospect's local time (8 PM in Florida, Oklahoma and Maryland). The Dialer checks this before every call.</li>
        <li>If someone asks not to be called again, mark <b>Do not call</b> right away. It blocks that number for everyone at the firm.</li>
        <li>Personal lines must be checked against the National Do Not Call list before calling; business lines are the default for cold calls. The Dialer warns you when a check is missing.</li>
        <li>No more than 3 calls to the same person in 24 hours (stricter states enforce this).</li>
        {ins ? <>
          <li>Don't quote premiums or recommend a policy unless you're licensed in that state for that line. Unlicensed? Book the meeting with a licensed agent.</li>
          <li>Never cold call about Medicare plans. Medicare marketing has its own rules; leave it to licensed agents with a scope-of-appointment.</li>
        </> : <>
          <li>Don't give investment advice, name returns or predict markets. Your job is to book the conversation with the advisor.</li>
          <li>No promises or guarantees ("you'll save", "beat the market"). Testimonials and performance claims need compliance approval.</li>
        </>}
        <li>Every text, email or post you send about the firm must be approved by compliance first. Use only the firm's approved wording.</li>
        <p className="list-none pt-1 text-[11px] text-white/40">General guidance only. Your firm's compliance officer has the final word.</p>
      </ul>
    ) },
    { k: "objections", t: "4 · Objections", body: (
      <div className="space-y-1.5">
        <p className="text-sm text-white/75">Your firm has {pb.objections.length} prepared answers. Learn the top five first: {pb.objections.slice(0, 5).map((o) => `"${o.objection}"`).join(", ")}.</p>
        <Link to="/rep/playbook" className="text-xs text-[hsl(197,100%,68%)] hover:underline">Practice with cards</Link>
      </div>
    ) },
    { k: "rhythm", t: "5 · Your daily rhythm", body: (
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-white/80">
        <li>Start with callbacks due (the Dialer puts them first), then new leads.</li>
        <li>Block your best hours for dialing. My Stats shows when you reach people most.</li>
        <li>Log every call: outcome, objection and a one-line note. That's what makes your coaching and stats useful.</li>
        <li>Log every meeting's outcome the same day so {words.clients.toLowerCase()} and the pipeline stay right.</li>
        <li>Out of leads? Claim a batch in Lead Organization or pull new ones in Lead Sourcing.</li>
      </ul>
    ) },
  ];
  const n = MODULES.filter((m) => done[`${firm.id}:${m.k}`]).length;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title="Training Center" sub="Everything you need to sell for this firm: how it works, the call, the rules and the rhythm." />
      <div className={`${card} flex items-center gap-4 p-4`}>
        <GraduationCap className="h-8 w-8 text-[hsl(197,92%,68%)]" />
        <div className="flex-1"><p className="text-sm font-semibold text-white">{n} of {MODULES.length} complete</p><div className="mt-1.5 h-1.5 rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-[hsl(152,62%,50%)]" style={{ width: `${(n / MODULES.length) * 100}%` }} /></div></div>
      </div>
      {MODULES.map((m) => {
        const isDone = !!done[`${firm.id}:${m.k}`];
        return (
          <div key={m.k} className={card}>
            <button onClick={() => setOpen(open === m.k ? null : m.k)} className="flex w-full items-center gap-3 p-4 text-left">
              {isDone ? <CheckCircle2 className="h-5 w-5 text-emerald-300" /> : <Circle className="h-5 w-5 text-white/30" />}
              <span className="flex-1 text-sm font-semibold text-white">{m.t}</span>
              <ChevronDown className={`h-4 w-4 text-white/40 transition-transform ${open === m.k ? "rotate-180" : ""}`} />
            </button>
            {open === m.k && (
              <div className="border-t border-white/[0.06] px-4 pb-4 pt-3">
                {m.body}
                <button onClick={() => toggle(m.k)} className={`mt-4 rounded-lg px-3 py-1.5 text-xs font-semibold ${isDone ? "border border-white/15 text-white/70" : "bg-[hsl(152,62%,42%)] text-white"}`}>{isDone ? "Mark as not done" : "Mark complete"}</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
