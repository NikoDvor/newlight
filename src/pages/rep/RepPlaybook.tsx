import { useMemo, useState } from "react";
import { BookOpen, Shuffle, Eye, Check, X, MessageSquare } from "lucide-react";
import { useFirm } from "@/pages/firm/FirmLayout";
import { PageHeader, card } from "@/pages/firm/firmUi";
import { usePlaybook } from "@/pages/firm/firmPlaybookHook";
import { Blanks } from "@/components/firm/PlaybookEditor";
import { useActingUser } from "./repContext";

/**
 * Salesman "Scripts & Objections" (Dec 15 2026): the firm's call script and objection answers with the firm's
 * details filled in, plus practice cards (say your answer out loud, reveal the firm's, mark it). Practice scores stay
 * on this device. The firm edits the playbook in its Templates page; salesmen read it.
 */
const KEY = "nl-rep-practice";
type Score = Record<string, { right: number; tries: number }>;

export default function RepPlaybook() {
  const { firm } = useFirm();
  const acting = useActingUser();
  const { pb } = usePlaybook(firm.id, firm.firm_type);
  const [tab, setTab] = useState<"script" | "objections" | "practice">("script");
  const [score, setScore] = useState<Score>(() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } });
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  const [order, setOrder] = useState<number[]>([]);
  const vals = { ...pb.profile, "Your name": (acting.rep?.name || "").split(" ")[0] };
  const deck = useMemo(() => (order.length === pb.objections.length ? order : pb.objections.map((_, k) => k)), [order, pb.objections]);
  const card0 = pb.objections[deck[i % Math.max(1, deck.length)]];
  const mark = (ok: boolean) => {
    if (!card0) return;
    const k = card0.objection;
    const next = { ...score, [k]: { right: (score[k]?.right || 0) + (ok ? 1 : 0), tries: (score[k]?.tries || 0) + 1 } };
    setScore(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage off */ }
    setShow(false); setI((x) => x + 1);
  };
  const mastered = pb.objections.filter((o) => (score[o.objection]?.right || 0) >= 3).length;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="Scripts & Objections" sub="Your firm's call script and answers, with the firm's details filled in. Practice until they're automatic." />
      <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.04] p-1">
        {[{ k: "script", l: "Call script" }, { k: "objections", l: `Objections · ${pb.objections.length}` }, { k: "practice", l: `Practice · ${mastered}/${pb.objections.length}` }].map((t) => (
          <button key={t.k} onClick={() => setTab(t.k as any)} className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${tab === t.k ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`}>{t.l}</button>
        ))}
      </div>
      {tab === "script" ? (
        <div className="space-y-3">
          {pb.steps.map((s, k) => (
            <div key={s.k} className={`${card} p-4`}>
              <p className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[hsl(197,92%,68%)]"><span className="grid h-5 w-5 place-items-center rounded-full bg-white/10 text-[10px] text-white">{k + 1}</span>{s.label}</p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/85"><Blanks text={s.text} values={vals} preview /></p>
            </div>
          ))}
          <p className="text-[11px] text-white/40">Words in [brackets] are filled in on each call (the prospect's name, the day and time).</p>
        </div>
      ) : tab === "objections" ? (
        <div className="space-y-3">
          {pb.objections.map((o) => (
            <div key={o.objection} className={`${card} p-4`}>
              <p className="flex items-center gap-2 text-sm font-semibold text-white"><MessageSquare className="h-4 w-4 text-amber-300" /> "{o.objection}"</p>
              <p className="mt-2 text-sm text-white/80"><Blanks text={o.response} values={vals} preview /></p>
              {o.followup && <p className="mt-2 text-[13px] text-white/55">Then ask: <Blanks text={o.followup} values={vals} preview /></p>}
            </div>
          ))}
        </div>
      ) : !card0 ? <p className="text-sm text-white/45">Your firm hasn't added objections yet.</p> : (
        <div className={`${card} p-6`}>
          <div className="mb-4 flex items-center justify-between text-[11px] text-white/45">
            <span>Card {(i % deck.length) + 1} of {deck.length} · say your answer out loud, then reveal</span>
            <button onClick={() => { setOrder([...deck].sort(() => Math.random() - 0.5)); setI(0); setShow(false); }} className="inline-flex items-center gap-1 hover:text-white"><Shuffle className="h-3.5 w-3.5" /> Shuffle</button>
          </div>
          <p className="text-center text-xl font-semibold text-white">"{card0.objection}"</p>
          {show ? (
            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/85">
              <Blanks text={card0.response} values={vals} preview />
              {card0.followup && <p className="mt-2 text-white/55">Then ask: <Blanks text={card0.followup} values={vals} preview /></p>}
            </div>
          ) : null}
          <div className="mt-5 flex justify-center gap-2">
            {!show ? <button onClick={() => setShow(true)} className="inline-flex items-center gap-2 rounded-xl bg-[hsl(211,96%,55%)] px-4 py-2 text-sm font-semibold text-white"><Eye className="h-4 w-4" /> Reveal the firm's answer</button> : (
              <>
                <button onClick={() => mark(false)} className="inline-flex items-center gap-2 rounded-xl border border-rose-400/40 px-4 py-2 text-sm text-rose-200"><X className="h-4 w-4" /> Missed it</button>
                <button onClick={() => mark(true)} className="inline-flex items-center gap-2 rounded-xl bg-[hsl(152,62%,42%)] px-4 py-2 text-sm font-semibold text-white"><Check className="h-4 w-4" /> Nailed it</button>
              </>
            )}
          </div>
          <p className="mt-4 text-center text-[11px] text-white/40">{score[card0.objection] ? `You've nailed this ${score[card0.objection].right} of ${score[card0.objection].tries} times.` : "First time on this one."} Three right = mastered.</p>
        </div>
      )}
      <p className="flex items-center gap-1.5 text-[11px] text-white/35"><BookOpen className="h-3 w-3" /> Your firm keeps this up to date. If an answer doesn't work on calls, tell your manager.</p>
    </div>
  );
}
