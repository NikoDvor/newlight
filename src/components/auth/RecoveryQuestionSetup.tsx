import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { RECOVERY_QUESTIONS, questionLabel } from "@/lib/recoveryQuestions";

const inputStyle: React.CSSProperties = { background: "hsla(222,30%,12%,.9)", border: "1px solid hsla(211,60%,40%,.35)", color: "white" };
const cls = "w-full h-11 px-3 rounded-md text-sm outline-none placeholder:text-white/30 focus:border-[hsl(211,96%,60%)]";

/** Pick one of the 7 questions and type an answer. Saves when the person taps Save (signed-in only). */
export function RecoveryQuestionSetup({ onSaved }: { onSaved?: () => void }) {
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [key, setKey] = useState(RECOVERY_QUESTIONS[0].key);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: "err" | "ok"; text: string } | null>(null);

  const load = async () => { const { data } = await (supabase as any).rpc("nl_my_recovery_question"); setCurrent(data ?? null); };
  useEffect(() => { load(); }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null); setBusy(true);
    const { error } = await (supabase as any).rpc("nl_set_recovery_question", { _key: key, _answer: answer });
    setBusy(false);
    if (error) return setMsg({ t: "err", text: /jwt|session|sign in/i.test(error.message) ? "Your sign-in session expired. Sign out, sign back in, then try again." : error.message });
    setAnswer(""); setMsg({ t: "ok", text: "Saved. You can now use this to get back in." }); await load(); onSaved?.();
  };
  const remove = async () => { await (supabase as any).rpc("nl_remove_recovery_question"); setMsg({ t: "ok", text: "Removed." }); load(); };

  return (
    <form onSubmit={save} className="space-y-3">
      {current !== undefined && (
        <p className="text-xs text-white/60">
          {current ? <>Currently set: <b className="text-white">{questionLabel(current)}</b> (your answer is hidden). Saving a new one replaces it.</> : "Not set yet."}
        </p>
      )}
      <div>
        <label className="text-[11px] text-white/45 mb-1.5 block font-semibold tracking-wider uppercase">Question</label>
        <select value={key} onChange={(e) => setKey(e.target.value)} className={cls} style={inputStyle}>
          {RECOVERY_QUESTIONS.map((q) => <option key={q.key} value={q.key}>{q.label}</option>)}
        </select>
      </div>
      <div>
        <label className="text-[11px] text-white/45 mb-1.5 block font-semibold tracking-wider uppercase">Your answer (typed)</label>
        <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your answer" autoComplete="off" autoCapitalize="none" required minLength={2} className={cls} style={inputStyle} />
        <p className="text-[11px] text-white/35 mt-1">You must type it exactly the same way to get in (capital letters and spaces count), so pick something you'll always remember.</p>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-gradient flex-1 h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-70">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : current ? "Replace question" : "Save question"}
        </button>
        {current && <button type="button" onClick={remove} className="h-11 px-4 rounded-xl text-sm text-white/60 border border-white/10 hover:bg-white/5">Remove</button>}
      </div>
      {msg && <p className={`text-xs ${msg.t === "ok" ? "text-emerald-400/90" : "text-red-400/80"}`}>{msg.text}</p>}
    </form>
  );
}
