import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Mail, KeyRound, Smartphone, LifeBuoy, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { questionLabel, SUPPORT_EMAIL, SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_TEL } from "@/lib/recoveryQuestions";

type Mode = "menu" | "question" | "device" | "support";

const inputStyle: React.CSSProperties = {
  background: "hsla(222,30%,12%,.9)", border: "1px solid hsla(211,60%,40%,.35)", color: "white",
};
const inputCls = "w-full h-11 px-3 rounded-md text-sm outline-none placeholder:text-white/30 focus:border-[hsl(211,96%,60%)]";

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("account-recovery", { body });
  if (error) {
    // functions.invoke hides the JSON body on non-2xx; try to surface the message.
    let msg = "Something went wrong. Try again.";
    try { const j = await (error as any).context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep default */ }
    return { data: null as any, error: msg };
  }
  return { data: data as any, error: null as string | null };
}

export function ForgotPasswordPanel({ email, onClose, onEmailLink, emailSending }: {
  email: string; onClose: () => void; onEmailLink: () => void; emailSending: boolean;
}) {
  const [mode, setMode] = useState<Mode>("menu");
  const needEmail = !email.trim();

  const Option = ({ icon: Icon, title, sub, onClick, disabled }: { icon: any; title: string; sub: string; onClick: () => void; disabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={disabled}
      className="w-full flex items-center gap-3 text-left rounded-xl px-3 py-3 border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] transition-colors disabled:opacity-50">
      <Icon className="h-5 w-5 shrink-0" style={{ color: "hsl(211,96%,65%)" }} />
      <span><span className="block text-sm font-semibold text-white">{title}</span><span className="block text-xs text-white/50">{sub}</span></span>
    </button>
  );

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">{mode === "menu" ? "How do you want to get back in?" : ""}</p>
        <button type="button" onClick={mode === "menu" ? onClose : () => setMode("menu")} className="text-xs text-white/50 hover:text-white/80 inline-flex items-center gap-1">
          <ArrowLeft className="h-3 w-3" />{mode === "menu" ? "Close" : "Back"}
        </button>
      </div>

      {mode === "menu" && (
        <div className="space-y-2">
          {needEmail && <p className="text-xs text-amber-300/80">Enter your email in the box above first.</p>}
          <Option icon={Mail} title="Email me a reset link" sub="We send a link to your inbox." disabled={needEmail || emailSending} onClick={onEmailLink} />
          <Option icon={KeyRound} title="Answer my security question" sub="Type the answer you saved to set a new password." disabled={needEmail} onClick={() => setMode("question")} />
          <Option icon={Smartphone} title="Approve from a signed-in device" sub="Tap Approve on a phone or computer that's already logged in." disabled={needEmail} onClick={() => setMode("device")} />
          <Option icon={LifeBuoy} title="Contact customer support" sub="Email or call us and we'll help you in." onClick={() => setMode("support")} />
        </div>
      )}

      {mode === "question" && <QuestionFlow email={email.trim().toLowerCase()} onDone={onClose} />}
      {mode === "device" && <DeviceFlow email={email.trim().toLowerCase()} />}

      {mode === "support" && (
        <div className="space-y-2 text-sm text-white/80">
          <a href={`mailto:${SUPPORT_EMAIL}?subject=Help%20signing%20in`} className="block rounded-xl px-3 py-3 border border-white/10 bg-white/[0.03] hover:bg-white/[0.07]">
            <span className="block font-semibold text-white">Email us</span><span className="text-xs text-white/60">{SUPPORT_EMAIL}</span>
          </a>
          <a href={`tel:${SUPPORT_PHONE_TEL}`} className="block rounded-xl px-3 py-3 border border-white/10 bg-white/[0.03] hover:bg-white/[0.07]">
            <span className="block font-semibold text-white">Call us</span><span className="text-xs text-white/60">{SUPPORT_PHONE_DISPLAY} (calls only, no texts)</span>
          </a>
        </div>
      )}
    </div>
  );
}

function QuestionFlow({ email, onDone }: { email: string; onDone: () => void }) {
  const [qKey, setQKey] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: "err" | "ok"; text: string } | null>(null);

  useEffect(() => { (async () => { const { data } = await call({ action: "question", email }); setQKey(data?.question_key ?? null); })(); }, [email]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    if (pw.length < 8) return setMsg({ t: "err", text: "New password must be at least 8 characters." });
    if (pw !== pw2) return setMsg({ t: "err", text: "The two passwords don't match." });
    setBusy(true);
    const { data, error } = await call({ action: "reset_with_answer", email, answer, new_password: pw });
    setBusy(false);
    if (error) return setMsg({ t: "err", text: error });
    if (data?.status === "ok") { setMsg({ t: "ok", text: "Password changed. Sign in with your new password." }); setTimeout(onDone, 1800); return; }
    if (data?.status === "locked") {
      const mins = Math.max(1, Math.ceil((data.seconds ?? 900) / 60));
      return setMsg({ t: "err", text: `Too many wrong answers. Try again in ${mins >= 60 ? `${Math.ceil(mins / 60)} hour(s)` : `${mins} minute(s)`}, or use another option.` });
    }
    setMsg({ t: "err", text: "That answer doesn't match. Check spelling and try again." });
  };

  if (!qKey) return <p className="text-xs text-white/50 flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" />Loading…</p>;
  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="text-[11px] text-white/45 mb-1.5 block font-semibold tracking-wider uppercase">{questionLabel(qKey)}</label>
        <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your answer" autoComplete="off" autoCapitalize="none" required className={inputCls} style={inputStyle} />
        <p className="text-[11px] text-white/35 mt-1">Capital letters don't matter.</p>
      </div>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+ characters)" autoComplete="new-password" required className={inputCls} style={inputStyle} />
      <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Confirm new password" autoComplete="new-password" required className={inputCls} style={inputStyle} />
      <button type="submit" disabled={busy} className="btn-gradient w-full h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-70">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Set new password"}
      </button>
      {msg && <p className={`text-xs text-center ${msg.t === "ok" ? "text-emerald-400/90" : "text-red-400/80"}`}>{msg.text}</p>}
    </form>
  );
}

function DeviceFlow({ email }: { email: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<{ number: number } | "loading" | "expired" | "denied" | "error">("loading");
  const stop = useRef(false);

  useEffect(() => {
    stop.current = false;
    let timer: number | undefined;
    (async () => {
      const { data, error } = await call({ action: "request_approval", email });
      if (error || !data?.request_id) return setState("error");
      setState({ number: data.match_number });
      const started = Date.now();
      const tick = async () => {
        if (stop.current) return;
        if (Date.now() - started > 5 * 60 * 1000) return setState("expired");
        const { data: p } = await call({ action: "poll", request_id: data.request_id, secret: data.secret });
        if (stop.current) return;
        if (p?.status === "approved" && p.token_hash) {
          const { error: vErr } = await supabase.auth.verifyOtp({ token_hash: p.token_hash, type: "magiclink" });
          if (vErr) return setState("error");
          navigate("/dashboard", { replace: true });
          return;
        }
        if (p?.status === "denied") return setState("denied");
        if (p?.status === "expired") return setState("expired");
        timer = window.setTimeout(tick, 2500);
      };
      timer = window.setTimeout(tick, 2500);
    })();
    return () => { stop.current = true; if (timer) window.clearTimeout(timer); };
  }, [email, navigate]);

  if (state === "loading") return <p className="text-xs text-white/50 flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" />Sending the request…</p>;
  if (state === "expired") return <p className="text-sm text-amber-300/90">That request timed out. Go back and try again.</p>;
  if (state === "denied") return <p className="text-sm text-red-400/80">The request was declined or the number didn't match. Go back to try again.</p>;
  if (state === "error") return <p className="text-sm text-red-400/80">Couldn't start the request. Try again, or use another option.</p>;
  return (
    <div className="text-center space-y-3">
      <p className="text-sm text-white/80">Open NewLight on a phone or computer where you're already signed in. A prompt will appear. Tap this number:</p>
      <div className="text-5xl font-bold tracking-widest" style={{ color: "hsl(211,96%,65%)" }}>{state.number}</div>
      <p className="text-xs text-white/45 flex items-center justify-center gap-2"><Loader2 className="h-3 w-3 animate-spin" />Waiting for approval… (5 minutes)</p>
      <p className="text-[11px] text-white/35">No signed-in device? Go back and pick another option.</p>
    </div>
  );
}
