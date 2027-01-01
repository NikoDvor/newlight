// Two-step sign-in by email or text code (Dec 23 2026, Niko). Off unless the firm turns it on (Activation Meeting (4)
// or Settings → Team logins): sub-account owner only, or every employee. The code goes to the person's email or phone,
// whichever the firm picked; no authenticator app or QR code. Server: firm-two-step + firm_two_step_status; the
// database's "two-step sign-in" policies read the verified session (migration 0097).
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cleanCode, codeReady } from "@/lib/mfa";

const db = supabase as any;
type State = "checking" | "ok" | "needed";

/** Does this person need a code for this firm right now? Fails open only when the status call itself can't run. */
export function useTwoStep(clientId: string | null | undefined, userId: string | null | undefined) {
  const [state, setState] = useState<State>(clientId ? "checking" : "ok");
  const [info, setInfo] = useState<{ method: string | null; required: boolean }>({ method: null, required: false });
  const check = useCallback(async () => {
    if (!clientId || !userId) { setState("ok"); return; }
    const { data, error } = await db.rpc("firm_two_step_status", { p_client_id: clientId });
    if (error) { setState("ok"); return; }
    const row = Array.isArray(data) ? data[0] : data;
    setInfo({ method: row?.method || null, required: !!row?.required });
    setState(row?.required && !row?.verified ? "needed" : "ok");
  }, [clientId, userId]);
  useEffect(() => { check(); }, [check]);
  return { state, info, recheck: check };
}

export function TwoStepScreen({ clientId, method, onDone, onSignOut, staff = false }: { clientId: string | null; method: string | null; onDone: () => void; onSignOut: () => void; staff?: boolean }) {
  const who = staff ? { staff: true } : { client_id: clientId };
  const [sentTo, setSentTo] = useState<string | null>(null);
  // A "Sign me in" link from the code email (captured in main.tsx) fills the code and signs in.
  const [code, setCode] = useState(() => { try { const c = sessionStorage.getItem("nl2step-code") || ""; sessionStorage.removeItem("nl2step-code"); return cleanCode(c); } catch { return ""; } });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sentOnce = useRef(false);
  // State updates are asynchronous: autofill, Enter and Continue can arrive together.
  const inFlight = useRef(false);
  const verified = useRef(false);
  const box = useRef<HTMLInputElement>(null);
  // Dec 28 2026: a code sent in the last 9 minutes is still good — a new tab or reload doesn't send another.
  const sentKey = `nl-2step-sent:${staff ? "staff" : clientId || ""}`;

  const send = useCallback(async () => {
    if (inFlight.current || verified.current) return;
    inFlight.current = true;
    setBusy(true); setErr(null);
    try {
      const { data, error } = await supabase.functions.invoke("firm-two-step", { body: { ...who, action: "send", origin: window.location.origin, return_path: window.location.pathname } });
      if (error || data?.error) { setErr(await responseMessage(data, error, "Couldn't send the code. Try again.")); return; }
      if (data?.required === false) { verified.current = true; onDone(); return; }
      setCode(""); tried.current = "";
      setSentTo(data?.sent_to || null);
      try { localStorage.setItem(sentKey, JSON.stringify({ at: Date.now(), to: data?.sent_to || null })); } catch { /* private mode */ }
    } catch { setErr("Couldn't send the code. Try again."); }
    finally { inFlight.current = false; setBusy(false); }
  }, [clientId, onDone, staff]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (sentOnce.current) return;
    sentOnce.current = true;
    if (codeReady(code)) return; // came from the email link: nothing to send
    try {
      const prev = JSON.parse(localStorage.getItem(sentKey) || "null");
      if (prev && Date.now() - prev.at < 9 * 60_000) { setSentTo(prev.to || "your inbox"); return; }
      // Dec 31 2026: Mike got three codes in one second (the screen mounted three times). Claim the send first.
      localStorage.setItem(sentKey, JSON.stringify({ at: Date.now(), to: null }));
    } catch { /* ignore */ }
    send();
  }, [send, sentKey]);

  const verify = async () => {
    if (inFlight.current || verified.current) return;
    // Reads the box itself too, so a code filled in by a password manager or the phone's autofill always counts.
    const value = cleanCode(box.current?.value || code);
    if (!codeReady(value)) { setErr("Enter the 6-digit code from the email."); return; }
    inFlight.current = true;
    setBusy(true); setErr(null);
    try {
      const { data, error } = await supabase.functions.invoke("firm-two-step", { body: { ...who, action: "verify", code: value } });
      if (error || data?.error) {
        setErr(await responseMessage(data, error, "That code didn't work.")); setCode(""); tried.current = "";
        try { localStorage.removeItem(sentKey); } catch { /* ignore */ }
        return;
      }
      verified.current = true;
      try { localStorage.removeItem(sentKey); } catch { /* ignore */ }
      onDone();
    } catch { setErr("Couldn't check the code. Try again."); setCode(""); tried.current = ""; }
    finally { inFlight.current = false; setBusy(false); }
  };
  // Signs in by itself once all 6 digits are in.
  const tried = useRef("");
  useEffect(() => { if (codeReady(code) && tried.current !== code && !busy) { tried.current = code; verify(); } }, [code, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const how = method === "sms" ? "text message" : "email";
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 p-6 text-white" style={{ background: "hsla(218,42%,10%,.92)" }}>
        <div className="mb-4 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-[hsl(197,92%,68%)]" /><h1 className="text-lg font-semibold">Two-step sign-in</h1></div>
        <p className="text-sm text-white/70">{sentTo ? `We sent a 6-digit code by ${how} to ${sentTo}. Enter it below.` : busy ? `Sending a code by ${how}…` : `We'll send a 6-digit code by ${how}.`}</p>
        <input ref={box} inputMode="numeric" autoComplete="one-time-code" aria-label="6-digit code" placeholder="123456" value={code}
          onChange={(e) => setCode(cleanCode(e.target.value))} onInput={(e) => setCode(cleanCode((e.target as HTMLInputElement).value))} onKeyDown={(e) => e.key === "Enter" && verify()}
          className="mt-4 w-full rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-center text-lg tracking-[0.4em] text-white" />
        {err && <p className="mt-2 text-xs text-rose-300">{err}</p>}
        <button disabled={busy} onClick={verify} className="mt-4 w-full rounded-lg bg-[hsl(211,96%,55%)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Continue</button>
        <div className="mt-4 flex items-center justify-between text-[11px] text-white/45">
          <button disabled={busy} onClick={() => { try { localStorage.removeItem(sentKey); } catch { /* ignore */ } send(); }} className="underline disabled:opacity-40">Send a new code</button>
          <button onClick={onSignOut} className="underline">Sign out</button>
        </div>
        <p className="mt-3 text-[11px] text-white/35">Codes expire after 10 minutes. Didn't get one? Check spam, or ask your manager to check the {method === "sms" ? "phone number" : "email"} on your profile.</p>
      </div>
    </div>
  );
}

// Non-2xx replies keep their useful explanation on the response, not data.
async function responseMessage(data: any, error: any, fallback: string): Promise<string> {
  if (typeof data?.error === "string") return data.error;
  try {
    const body = await error?.context?.clone().json();
    if (typeof body?.error === "string") return body.error;
  } catch { /* transport failure, rather than a code rejection */ }
  return fallback;
}

/** Dec 28 2026 (Niko): NewLight staff need an emailed code before the admin or staff portal opens (12-hour session). */
export function useStaffTwoStep(enabled: boolean, userId: string | null | undefined) {
  const [state, setState] = useState<State>(enabled ? "checking" : "ok");
  const check = useCallback(async () => {
    if (!enabled || !userId) { setState("ok"); return; }
    const { data, error } = await db.rpc("staff_two_step_status");
    if (error) { setState("ok"); return; } // the status call itself failing must not lock the team out
    const row = Array.isArray(data) ? data[0] : data;
    setState(row?.required && !row?.verified ? "needed" : "ok");
  }, [enabled, userId]);
  useEffect(() => { check(); }, [check]);
  return { state, recheck: check };
}

export function StaffTwoStepGate({ enabled, userId, signOut, children }: { enabled: boolean; userId: string | null | undefined; signOut: () => void; children: ReactNode }) {
  const g = useStaffTwoStep(enabled, userId);
  if (g.state === "ok") return <>{children}</>;
  if (g.state === "checking") return null;
  return <TwoStepScreen staff clientId={null} method="email" onDone={() => void g.recheck()} onSignOut={signOut} />;
}
