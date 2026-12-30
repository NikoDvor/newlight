import { PasswordRules } from "@/components/auth/PasswordRules";
import { PASSWORD_HINT, passwordProblemFull } from "@/lib/passwordRules";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { RecoveryQuestionSetup } from "@/components/auth/RecoveryQuestionSetup";
import { SUPPORT_EMAIL, SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_TEL } from "@/lib/recoveryQuestions";

const inputStyle: React.CSSProperties = { background: "hsla(222,30%,12%,.9)", border: "1px solid hsla(211,60%,40%,.35)", color: "white" };
const cls = "w-full h-11 px-3 rounded-md text-sm outline-none placeholder:text-white/30 focus:border-[hsl(211,96%,60%)]";
const card: React.CSSProperties = { background: "hsl(222,38%,9%)", border: "1px solid hsla(211,60%,40%,.3)" };

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl p-5 space-y-3" style={card}>
      <div>
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        {hint && <p className="text-xs text-white/50 mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const SESSION_MSG = "Your sign-in session expired. Sign out, sign back in, then try again.";
async function hasSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return true;
  const { data: r } = await supabase.auth.refreshSession();
  return !!r.session;
}
const friendly = (msg: string) => (/session missing/i.test(msg) ? SESSION_MSG : msg);

function Msg({ m }: { m: { t: "ok" | "err"; text: string } | null }) {
  return m ? <p className={`text-xs ${m.t === "ok" ? "text-emerald-400/90" : "text-red-400/80"}`}>{m.text}</p> : null;
}

function EmailForm({ current }: { current: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [m, setM] = useState<{ t: "ok" | "err"; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setM(null);
    const next = email.trim().toLowerCase();
    if (!next || next === current.toLowerCase()) return setM({ t: "err", text: "Enter a different email." });
    setBusy(true);
    if (!(await hasSession())) { setBusy(false); return setM({ t: "err", text: SESSION_MSG }); }
    const { error } = await supabase.auth.updateUser({ email: next }, { emailRedirectTo: `${window.location.origin}/auth` });
    setBusy(false);
    if (error) return setM({ t: "err", text: friendly(error.message) });
    setEmail(""); setM({ t: "ok", text: "Check your inbox to confirm the new email. Your login changes after you confirm." });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-xs text-white/60">Current email: <b className="text-white">{current}</b></p>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="New email" autoComplete="email" required className={cls} style={inputStyle} />
      <button type="submit" disabled={busy} className="btn-gradient w-full h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-70">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Change email"}
      </button>
      <Msg m={m} />
    </form>
  );
}

function PasswordForm() {
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [m, setM] = useState<{ t: "ok" | "err"; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setM(null);
    { const bad = await passwordProblemFull(pw); if (bad) return setM({ t: "err", text: bad }); }
    if (pw !== pw2) return setM({ t: "err", text: "The two passwords don't match." });
    setBusy(true);
    if (!(await hasSession())) { setBusy(false); return setM({ t: "err", text: SESSION_MSG }); }
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setM({ t: "err", text: friendly(error.message) });
    setPw(""); setPw2(""); setM({ t: "ok", text: "Password changed." });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" autoComplete="new-password" required className={cls} style={inputStyle} />
      {pw && <PasswordRules value={pw} />}
      <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Confirm new password" autoComplete="new-password" required className={cls} style={inputStyle} />
      <button type="submit" disabled={busy} className="btn-gradient w-full h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-70">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Change password"}
      </button>
      <Msg m={m} />
    </form>
  );
}

/** Email, password and recovery methods in one place. Used on My Profile and the client Account page. */
export function AccountPanel() {
  const { user } = useWorkspace();
  if (!user) return null;
  return (
    <div className="w-full max-w-md space-y-5">
      <Section title="Email" hint="The email you sign in with."><EmailForm current={user.email ?? ""} /></Section>
      <Section title="Password"><PasswordForm /></Section>
      <Section title="Recovery methods" hint="Ways back in if you forget your password. Email reset is always on.">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-white/80">Security question</p>
          <p className="text-[11px] text-white/45">Pick one question and type an answer. It has to be typed exactly the same way to get in (capital letters and spaces count). On the sign-in screen: Forgot password, then "Answer my security question."</p>
          <RecoveryQuestionSetup />
        </div>
        <div className="border-t border-white/10 pt-3 text-xs text-white/55 space-y-0.5">
          <p className="font-semibold text-white/80">Customer support</p>
          <a href={`mailto:${SUPPORT_EMAIL}?subject=Help%20with%20my%20account`} className="block text-[hsl(211,96%,65%)] underline underline-offset-2">{SUPPORT_EMAIL}</a>
          <a href={`tel:${SUPPORT_PHONE_TEL}`} className="block text-[hsl(211,96%,65%)] underline underline-offset-2">Call: {SUPPORT_PHONE_DISPLAY} (calls only)</a>
        </div>
      </Section>
    </div>
  );
}
