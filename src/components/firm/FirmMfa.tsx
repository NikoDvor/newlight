// Two-factor login screen for firm users (Dec 23 2026, Niko). Shown by FirmAdminLayout before a real firm account
// opens: set up an authenticator app once (QR code), then enter its 6-digit code at each sign-in. Rules in
// src/lib/mfa.ts. Also signs firm users out after IDLE_MINUTES without activity.
import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ACTIVITY_KEY, cleanCode, codeReady, IDLE_MINUTES, idleExpired, mfaStep, mfaSwitchedOff, staffMfaRequired, staleFactors, type FactorLite, type MfaStep } from "@/lib/mfa";
import type { ReactNode } from "react";

type Gate = "checking" | MfaStep;

/** Where the signed-in person stands on two-factor login. `required` false = always ok. */
export function useMfaGate(required: boolean, userId: string | null | undefined) {
  const [state, setState] = useState<Gate>(required ? "checking" : "ok");
  const check = useCallback(async () => {
    if (!required) { setState("ok"); return; }
    const [{ data: aal }, { data: f }] = await Promise.all([supabase.auth.mfa.getAuthenticatorAssuranceLevel(), supabase.auth.mfa.listFactors()]);
    setState(mfaStep(aal?.currentLevel, ((f?.all || []) as unknown) as FactorLite[]));
  }, [required]);
  useEffect(() => { check().catch(() => setState("enroll")); }, [check, userId]);
  return { state, recheck: check };
}

/** Signs firm users out after a stretch with no clicks, keys or scrolling. */
export function useIdleSignOut(enabled: boolean, _signOut: () => void | Promise<void>) {
  const last = useRef(Date.now());
  useEffect(() => {
    if (!enabled) return;
    const shared = () => { try { return Number(localStorage.getItem(ACTIVITY_KEY)) || 0; } catch { return 0; } };
    const bump = () => {
      last.current = Date.now();
      try { if (last.current - shared() > 30_000) localStorage.setItem(ACTIVITY_KEY, String(last.current)); } catch { /* private mode */ }
    };
    bump();
    const events = ["pointerdown", "keydown", "scroll", "touchstart", "focus", "visibilitychange"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = window.setInterval(() => {
      // Any tab's activity counts; a signed-out browser stays signed in on the person's other devices.
      if (idleExpired(Math.max(last.current, shared()), Date.now())) {
        window.clearInterval(t);
        void supabase.auth.signOut({ scope: "local" }).then(() => window.location.assign(window.location.pathname.startsWith("/firm") ? "/login" : "/"));
      }
    }, 60_000);
    return () => { events.forEach((e) => window.removeEventListener(e, bump)); window.clearInterval(t); };
  }, [enabled]);
}

let enrolling: Promise<any> | null = null;
async function enrollOnce(all: FactorLite[]) {
  if (enrolling) return enrolling;
  enrolling = (async () => {
    for (const s of staleFactors(all)) await supabase.auth.mfa.unenroll({ factorId: s.id }).catch(() => null);
    const name = `Authenticator ${new Date().toISOString().slice(0, 16).replace("T", " ")} ${Math.random().toString(36).slice(2, 6)}`;
    return supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: name });
  })();
  try { return await enrolling; } finally { setTimeout(() => { enrolling = null; }, 2000); }
}

export function FirmMfaScreen({ step, onDone, onSignOut, email, failOpen = false }: { step: "enroll" | "challenge"; onDone: () => void; onSignOut: () => void; email?: string | null; failOpen?: boolean }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      setErr(null);
      const { data: f, error: le } = await supabase.auth.mfa.listFactors();
      if (le) { if (live) setErr(le.message); return; }
      const all = ((f?.all || []) as unknown) as FactorLite[];
      if (step === "challenge") {
        const v = all.find((x) => x.status === "verified");
        if (live) setFactorId(v?.id || null);
        return;
      }
      // Dec 23 2026 fix: a half-finished setup (or two screens starting at once) left a factor with the same name, and
      // Supabase refuses duplicate names. Clear unverified ones, use a unique name, and start only one setup at a time.
      const { data, error } = await enrollOnce(all);
      if (!live) return;
      if (error && failOpen && mfaSwitchedOff(error.message)) { console.warn("Two-step sign-in is switched off for this project; letting staff in."); onDone(); return; }
      if (error || !data) { setErr(error?.message || "Couldn't start setup. Try again, or use Help to reach NewLight."); return; }
      setFactorId(data.id); setQr(data.totp.qr_code); setSecret(data.totp.secret);
    })();
    return () => { live = false; };
  }, [step]);

  const verify = async () => {
    if (!factorId || !codeReady(code)) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: cleanCode(code) });
    setBusy(false);
    if (error) { setErr(/invalid|expired/i.test(error.message) ? "That code didn't match. Use the newest code in your app." : error.message); setCode(""); return; }
    onDone();
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 p-6 text-white" style={{ background: "hsla(218,42%,10%,.92)" }}>
        <div className="mb-4 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-[hsl(197,92%,68%)]" /><h1 className="text-lg font-semibold">Two-step sign-in</h1></div>
        {step === "enroll" ? (
          <>
            <p className="text-sm text-white/70">{failOpen ? "NewLight's client data is protected with a second step." : "Your firm's data is protected with a second step."} Scan this code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password or Authy), then enter the 6-digit code it shows.</p>
            <div className="my-4 flex justify-center rounded-xl bg-white p-3">{qr ? <img src={qr} alt="Authenticator setup code" className="h-44 w-44" /> : <div className="h-44 w-44" />}</div>
            {secret && <p className="mb-3 break-all text-center text-[11px] text-white/45">Can't scan? Enter this key: <span className="font-mono text-white/70">{secret}</span></p>}
          </>
        ) : (
          <p className="mb-4 text-sm text-white/70">Open your authenticator app and enter the 6-digit code for NewLight{email ? ` (${email})` : ""}.</p>
        )}
        <input value={code} onChange={(e) => setCode(cleanCode(e.target.value))} onKeyDown={(e) => { if (e.key === "Enter") void verify(); }}
          inputMode="numeric" autoComplete="one-time-code" placeholder="123456" aria-label="6-digit code"
          className="w-full rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-white placeholder:text-white/25" />
        {err && <p className="mt-2 text-xs text-rose-300">{err}</p>}
        <button onClick={() => void verify()} disabled={busy || !factorId || !codeReady(code)}
          className="mt-4 w-full rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-40" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>
          {busy ? "Checking…" : step === "enroll" ? "Turn on and continue" : "Continue"}
        </button>
        <p className="mt-4 text-[11px] text-white/40">{failOpen ? "Lost your phone? Ask Niko to reset your two-step sign-in." : `Lost your phone? Ask your firm's owner or NewLight to reset your two-step sign-in. You'll be signed out after ${IDLE_MINUTES} minutes without activity.`}</p>
        <button onClick={onSignOut} className="mt-2 text-[11px] text-white/55 underline">Sign out</button>
      </div>
    </div>
  );
}

/** NewLight staff (admins, salesmen, support): the same two-step sign-in before the admin or salesman portal opens. */
export function StaffMfaGate({ isAdmin, role, viewingAs, userId, email, signOut, children }: { isAdmin: boolean; role: string | null | undefined; viewingAs: boolean; userId: string | null | undefined; email?: string | null; signOut: () => void; children: ReactNode }) {
  const need = staffMfaRequired({ isAdmin, role, viewingAs });
  const gate = useMfaGate(need, userId);
  const [passed, setPassed] = useState(false);
  if (!need || passed || gate.state === "ok") return <>{children}</>;
  if (gate.state === "checking") return null;
  return <FirmMfaScreen step={gate.state} email={email} failOpen onSignOut={signOut} onDone={() => { setPassed(true); gate.recheck(); }} />;
}
