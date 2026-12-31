// Public e-signing page for a firm's own client (Dec 31 2026, Niko · migration 0136): /sign/<token>. Shows the firm's
// name and logo (never NewLight's), the agreement, the first payment and wire instructions, then name + signature +
// "I agree". Reads with get_firm_sign, signs with firm_sign_submit (both by token; only its sha256 is stored).
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { fmtDay, money } from "@/lib/firmSign";

interface SignView { error?: string; firm?: string; logo?: string | null; color?: string | null; title?: string; doc_name?: string | null; doc_url?: string | null; wire_url?: string | null; amount_due?: number | null; due_on?: string | null; signer_name?: string | null; status?: "open" | "signed"; signed_at?: string | null; signed_name?: string | null }
const safeColor = (c?: string | null) => (c && /^#[0-9a-f]{3,8}$/i.test(c.trim()) ? c.trim() : "#2563eb");

export default function FirmSignPublic() {
  const { token = "" } = useParams();
  const [v, setV] = useState<SignView | null>(null);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);

  useEffect(() => {
    (supabase as any).rpc("get_firm_sign", { p_token: token }).then(({ data, error }: any) => {
      if (error) setV({ error: "We couldn't open this link. Try again in a minute." });
      else { setV(data || { error: "This link isn't active." }); if (data?.signer_name) setName(data.signer_name); if (data?.firm) document.title = `${data.firm} · ${data.title || "Agreement"}`; }
    });
  }, [token]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!; const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvas.current?.getContext("2d"); if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true; const p = pos(e);
    ctx.strokeStyle = "#3b82f6"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return; const ctx = canvas.current?.getContext("2d"); if (!ctx) return;
    const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); setDrawn(true);
  };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = canvas.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); setDrawn(false); };

  const sign = async () => {
    setErr(null);
    if (name.trim().length < 2) return setErr("Type your full name.");
    if (!drawn) return setErr("Sign in the box.");
    if (!agree) return setErr("Tick the box to agree.");
    setBusy(true);
    const sig = canvas.current!.toDataURL("image/png");
    const { data, error } = await (supabase as any).rpc("firm_sign_submit", { p_token: token, p_name: name.trim(), p_signature: sig, p_agree: true, p_agent: navigator.userAgent });
    setBusy(false);
    if (error) return setErr(error.message.replace(/^.*?: /, ""));
    setDone(data?.signed_at || new Date().toISOString());
  };

  const color = safeColor(v?.color);
  const isPdf = (() => { try { return !!v?.doc_url && /\.pdf$/i.test(new URL(v.doc_url).pathname); } catch { return false; } })();
  if (!v) return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">Loading…</div>;
  if (v.error) return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center text-sm text-slate-600">{v.error}</div>;
  const signedAt = done || (v.status === "signed" ? v.signed_at : null);

  return (
    <div data-no-backing className="min-h-screen bg-slate-50 px-4 py-8 text-slate-800">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className="h-1.5" style={{ background: color }} />
        <div className="p-6">
          <div className="flex items-center gap-3">
            {v.logo && <img src={v.logo} alt="" className="h-10 w-10 rounded object-contain" />}
            <div><p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color }}>{v.firm}</p><h1 className="text-xl font-bold text-slate-900" style={{ color: "#0f172a" }}>{v.title}</h1></div>
          </div>

          {signedAt ? (
            <div className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-emerald-200">
              <p className="font-semibold">Signed. Thank you{v.signed_name || name ? `, ${(v.signed_name || name).split(" ")[0]}` : ""}.</p>
              <p className="mt-1">Signed {new Date(signedAt).toLocaleString()}. {v.firm} has been told. Keep this page or the agreement link for your records.</p>
              {v.amount_due != null && <p className="mt-2">Next: wire the first payment of <b>{money(v.amount_due)}</b>{v.due_on ? ` by ${fmtDay(v.due_on)}` : ""}.{v.wire_url ? " " : ""}{v.wire_url && <a className="underline" href={v.wire_url} target="_blank" rel="noopener noreferrer">Wire instructions</a>}</p>}
              {v.doc_url && <p className="mt-2"><a className="underline" href={v.doc_url} target="_blank" rel="noopener noreferrer">Open the agreement</a></p>}
            </div>
          ) : (
            <>
              <p className="mt-4 text-sm text-slate-600">Please read the agreement below, then type your name, sign and agree. It takes about a minute.</p>
              {v.doc_url && (
                <div className="mt-4">
                  {isPdf ? <iframe src={v.doc_url} title="Agreement" className="h-[460px] w-full rounded-lg ring-1 ring-slate-200" /> : null}
                  <a href={v.doc_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold underline" style={{ color }}>Open the agreement{v.doc_name ? ` (${v.doc_name})` : ""} in a new tab</a>
                </div>
              )}
              {v.amount_due != null && (
                <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-200">
                  <p>First payment: <b>{money(v.amount_due)}</b>{v.due_on ? `, due by ${fmtDay(v.due_on)}` : ", due on signing"}, by bank wire.</p>
                  {v.wire_url && <a className="mt-1 inline-block underline" href={v.wire_url} target="_blank" rel="noopener noreferrer">Wire instructions</a>}
                </div>
              )}
              <label className="mt-5 block text-sm font-medium">Your full name
                <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" autoComplete="name" />
              </label>
              <div className="mt-4">
                <div className="flex items-center justify-between"><p className="text-sm font-medium">Sign here</p><button type="button" onClick={clear} className="text-xs text-slate-500 underline">Clear</button></div>
                <canvas ref={canvas} width={1200} height={300} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
                  className="mt-1 h-36 w-full rounded-lg bg-white ring-1 ring-slate-300" style={{ touchAction: "none" }} aria-label="Signature box" />
              </div>
              <label className="mt-4 flex items-start gap-2 text-sm">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
                <span>I have read this agreement and agree to sign it electronically. My typed name and signature have the same effect as signing on paper.</span>
              </label>
              {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
              <button type="button" disabled={busy} onClick={sign} className="mt-4 w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" style={{ background: color }}>{busy ? "Signing…" : "Sign the agreement"}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
