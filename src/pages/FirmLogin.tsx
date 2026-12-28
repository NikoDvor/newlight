// Dec 28 2026 (Niko): this page is also the firm's landing page — welcome, "Get the app" (one tap where the browser
// allows it, Share → Add to Home Screen steps on iPhone) and sign-in, over the 3D background tinted with the firm's
// color. Words stay factual (logo, welcome line, install, sign in) so a public page carries no marketing claims.
// A firm's own sign-in page (Dec 26 2026, Niko: white label, no NewLight name). /login/<workspace slug>, or the root of
// the firm's own app domain. Shows the firm's logo, colors and words (get_public_firm_login), signs in, and opens the
// firm account. The brand is remembered on the device so the installed app and later pages open in the firm's look.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Download, Loader2, Lock, Mail, PlusSquare, Share, Smartphone } from "lucide-react";
import NeuralBackground from "@/components/fx/NeuralBackground";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { appName, applyBrand, cleanBrand, installMode, rememberBrand, safeHex, type FirmBrand } from "@/lib/firmBrand";

const db = supabase as any;

export default function FirmLogin({ slugOverride }: { slugOverride?: string }) {
  const { slug: routeSlug } = useParams();
  const slug = slugOverride || routeSlug || "";
  const navigate = useNavigate();
  const { setActiveClientId, setViewMode } = useWorkspace();
  const [brand, setBrand] = useState<FirmBrand | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pwa = usePWAInstall();
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    db.rpc("get_public_firm_login", { _slug_or_domain: slug }).then(({ data }: any) => {
      const b = cleanBrand(Array.isArray(data) ? data[0] : data);
      setBrand(b);
      if (b) { rememberBrand(b); applyBrand(b); }
    }, () => setBrand(null));
  }, [slug]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand) return;
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) { setBusy(false); setMsg({ ok: false, text: error.message }); return; }
    const { data: roles } = await supabase.from("user_roles").select("role, client_id").eq("user_id", data.user!.id);
    const mine = (roles || []).some((r: any) => r.client_id === brand.firm_id);
    const staff = (roles || []).some((r: any) => ["admin", "operator"].includes(String(r.role)));
    if (!mine && !staff) {
      await supabase.auth.signOut();
      setBusy(false); setMsg({ ok: false, text: `This login isn't on ${brand.name}'s team.` });
      return;
    }
    setActiveClientId(brand.firm_id);
    setViewMode("workspace");
    navigate("/firm", { replace: true });
  };

  const forgot = async () => {
    if (!email.trim()) { setMsg({ ok: false, text: "Enter your email first, then click Forgot password." }); return; }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: "Check your inbox for a link to set a new password." });
  };

  if (brand === undefined) return <div className="flex min-h-screen items-center justify-center bg-[#0b1220]"><Loader2 className="h-6 w-6 animate-spin text-white/40" /></div>;
  if (!brand) return <div className="flex min-h-screen items-center justify-center bg-[#0b1220] p-6 text-center text-sm text-white/60">This sign-in page isn't set up. Check the link you were sent.</div>;

  const color = safeHex(brand.color);
  const name = appName(brand);
  const mode = installed ? "hidden" : installMode({ installed: pwa.isInstalled, canInstall: pwa.canInstall, ios: pwa.isIOS });
  const getApp = mode === "hidden" ? null : (
    <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0f172a]/80 p-5 text-white shadow-xl backdrop-blur">
      <p className="flex items-center gap-2 text-sm font-semibold"><Smartphone className="h-4 w-4" style={{ color }} /> Get the {name} app</p>
      {mode === "button" && (<>
        <p className="mt-1 text-xs text-white/55">Add it to your phone or computer — it opens like any other app, right to this sign-in.</p>
        <button type="button" onClick={async () => { if (await pwa.install()) setInstalled(true); }} className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md text-sm font-semibold text-white" style={{ background: color }}><Download className="h-4 w-4" /> Install {name}</button>
      </>)}
      {mode === "ios" && (
        <ol className="mt-2 space-y-1.5 text-xs text-white/75">
          <li className="flex items-center gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold">1</span> In Safari, tap <Share className="inline h-3.5 w-3.5" /> Share at the bottom</li>
          <li className="flex items-center gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold">2</span> Tap <PlusSquare className="inline h-3.5 w-3.5" /> Add to Home Screen</li>
          <li className="flex items-center gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold">3</span> Tap Add — {name} is on your home screen</li>
        </ol>
      )}
      {mode === "other" && <p className="mt-1 text-xs text-white/55">On a phone, open this link and add it to your home screen. On a computer, open it in Chrome or Edge and use Install in the address bar — or just bookmark it.</p>}
    </div>
  );
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0b1220]">
      <NeuralBackground />
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at top, ${color}40, transparent 60%)` }} />
      <div className="relative z-[1] mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center gap-8 p-6 md:flex-row md:items-center md:justify-between md:gap-12">
        <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center text-white md:items-start md:text-left">
          {brand.logo ? <img src={brand.logo} alt={brand.name} className="max-h-20 max-w-[260px] object-contain" />
            : <div className="flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-bold" style={{ background: color }}>{brand.name.slice(0, 1)}</div>}
          <div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Welcome to {name}</h1>
            <p className="mt-2 text-sm text-white/60">{brand.login_text || `${brand.name}'s team workspace. Sign in, or add the app to your phone.`}</p>
          </div>
          <div className="hidden w-full md:block">{getApp}</div>
        </div>
      <form onSubmit={signIn} className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0f172a]/90 p-7 text-white shadow-2xl backdrop-blur">
        <p className="mb-5 text-base font-semibold">Sign in</p>
        <label className="block text-[11px] uppercase tracking-wider text-white/45">Email</label>
        <div className="relative mt-1"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 w-full rounded-md border border-white/10 bg-white/[0.05] pl-9 pr-3 text-sm outline-none focus:border-white/30" /></div>
        <label className="mt-4 block text-[11px] uppercase tracking-wider text-white/45">Password</label>
        <div className="relative mt-1"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 w-full rounded-md border border-white/10 bg-white/[0.05] pl-9 pr-3 text-sm outline-none focus:border-white/30" /></div>
        {msg && <p className={`mt-3 text-xs ${msg.ok ? "text-emerald-300" : "text-rose-300"}`}>{msg.text}</p>}
        <button disabled={busy} className="mt-5 h-11 w-full rounded-md text-sm font-semibold text-white disabled:opacity-50" style={{ background: color }}>{busy ? "Signing in…" : "Sign in"}</button>
        <button type="button" disabled={busy} onClick={forgot} className="mt-3 w-full text-center text-xs text-white/50 underline">Forgot password?</button>
        <button type="button" onClick={() => { rememberBrand(null); navigate("/auth?staff=1"); }} className="mt-4 w-full text-center text-[10px] text-white/25 hover:text-white/50">Not on {brand.name}'s team?</button>
      </form>
        <div className="w-full max-w-sm md:hidden">{getApp}</div>
      </div>
    </div>
  );
}
