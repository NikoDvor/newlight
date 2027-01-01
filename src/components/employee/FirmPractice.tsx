// Dec 26 2026 (Niko · Dialer Wave 3): the practice prospect and the Practice Vault. Only when the firm turned it on in
// Form 4 → Dialer. The rep talks out loud (browser speech: Chrome or Edge, no extra software) or types; an AI plays the
// prospect, then scores the round. Rounds are saved: the rep sees their own, owners/managers see everyone's and can
// mark a round as a team example or delete it, other reps see team examples. Practice is not a call record.
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { scenariosFor, scenarioByKey, type Turn } from "@/lib/firmPractice";
import { Mic, MicOff, Send, Star, Trash2, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";

const db = supabase as any;
const card = "rounded-lg border border-white/10 bg-white/[0.02] p-3";
const h = "text-[10px] font-bold uppercase tracking-wider text-white/45";
const btn = "inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold";
const SR: any = typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;

const blobToB64 = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.readAsDataURL(b); });

export function FirmPractice({ cap, canManage, initial }: { cap: number; canManage: boolean; initial?: string }) {
  const scope = getAccountScope();
  const scenarios = scenariosFor(scope?.firmType);
  const [pick, setPick] = useState((initial && scenarios.some((s) => s.key === initial) ? initial : "") || scenarios[0]?.key || "");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voice, setVoice] = useState(true);
  const [result, setResult] = useState<any>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [vault, setVault] = useState<any[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const started = useRef<number>(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const recog = useRef<any>(null);

  const loadVault = () => scope?.clientId && db.from("firm_practice_sessions").select("id, user_id, rep_name, scenario, total, tip, score, transcript, audio_path, is_example, created_at").eq("client_id", scope.clientId).order("created_at", { ascending: false }).limit(60).then(({ data }: any) => setVault(data || [])).catch(() => {});
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setMe(data.user?.id || null)); loadVault(); }, [scope?.clientId]);

  const speak = (text: string) => { if (!voice || typeof speechSynthesis === "undefined") return; const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); };
  const call = async (action: string, extra: any = {}) => {
    const { data, error } = await supabase.functions.invoke("practice-bot", { body: { action, client_id: scope?.clientId, scenario: pick, ...extra } });
    const msg = (data as any)?.error || (error ? (await (error as any).context?.json?.().catch(() => null))?.error || "Practice isn't available right now" : null);
    if (msg) { toast.error(msg); return null; }
    if ((data as any)?.left != null) setLeft((data as any).left);
    return data as any;
  };

  const start = async () => {
    setResult(null); setTurns([]); started.current = Date.now(); chunks.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream); r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data); r.start(1000); rec.current = r;
    } catch { /* typing still works without a microphone */ }
    setBusy(true); const d = await call("turn", { turns: [] }); setBusy(false);
    if (d?.reply) { setTurns([{ role: "prospect", text: d.reply }]); speak(d.reply); }
  };
  const say = async (text: string) => {
    if (!text.trim() || busy) return;
    const next: Turn[] = [...turns, { role: "rep", text: text.trim() }];
    setTurns(next); setDraft(""); setBusy(true);
    const d = await call("turn", { turns: next }); setBusy(false);
    if (d?.reply) { setTurns([...next, { role: "prospect", text: d.reply }]); speak(d.reply); }
  };
  const listen = () => {
    if (!SR) return toast.error("Talking works in Chrome or Edge. You can type instead.");
    if (listening) { recog.current?.stop(); return; }
    const r = new SR(); r.lang = "en-US"; r.interimResults = false; r.continuous = false;
    r.onresult = (e: any) => say(Array.from(e.results).map((x: any) => x[0].transcript).join(" "));
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    recog.current = r; setListening(true); r.start();
  };
  const finish = async () => {
    setBusy(true);
    let audio = "";
    if (rec.current && rec.current.state !== "inactive") {
      await new Promise<void>((res) => { rec.current!.onstop = () => res(); rec.current!.stop(); });
      rec.current.stream.getTracks().forEach((t) => t.stop());
      if (chunks.current.length) audio = await blobToB64(new Blob(chunks.current, { type: "audio/webm" }));
    }
    const d = await call("score", { turns, audio, duration_sec: Math.round((Date.now() - started.current) / 1000) });
    setBusy(false); speechSynthesis?.cancel?.();
    if (d?.score) { setResult(d.score); loadVault(); }
  };
  const markExample = async (id: string, v: boolean) => { const { error } = await db.from("firm_practice_sessions").update({ is_example: v }).eq("id", id); if (error) toast.error("Couldn't change that"); else loadVault(); };
  const remove = async (id: string) => { if (!window.confirm("Delete this practice round and its recording? This can't be undone.")) return; const { error } = await db.from("firm_practice_sessions").delete().eq("id", id); if (error) toast.error("Couldn't delete"); else { toast.success("Round deleted"); loadVault(); } };
  const play = async (id: string) => {
    const { data: s } = await supabase.auth.getSession();
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/practice-bot`, { method: "POST", headers: { Authorization: `Bearer ${s.session?.access_token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "" }, body: JSON.stringify({ action: "audio", client_id: scope?.clientId, session_id: id }) });
    if (!r.ok) return toast.error("No recording for this round");
    new Audio(URL.createObjectURL(await r.blob())).play();
  };

  const sc = scenarioByKey(pick);
  const live = turns.length > 0 && !result;
  const mine = vault.filter((v) => v.user_id === me);
  const shown = canManage ? vault : vault.filter((v) => v.user_id === me || v.is_example);

  return (
    <div className="space-y-3">
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className={h}>Practice prospect · not a real call</div>
          <div className="text-[11px] text-white/45">{left != null ? `${left} of ${cap} rounds left today` : `Up to ${cap} rounds a day`}</div>
        </div>
        {!live && (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {scenarios.map((s) => (
              <button key={s.key} onClick={() => setPick(s.key)} className={`rounded-md border p-2 text-left text-xs ${pick === s.key ? "border-cyan-400/60 bg-cyan-400/10" : "border-white/10 hover:border-white/25"}`}>
                <div className="font-semibold text-white">{s.title}{s.hard && <span className="ml-1 rounded bg-rose-500/20 px-1 text-[10px] text-rose-200">Hard</span>}</div>
                <div className="mt-0.5 text-white/50">Goal: {s.goal}</div>
              </button>
            ))}
          </div>
        )}
        {!live && <div className="mt-3 flex flex-wrap items-center gap-2">
          <button disabled={busy || !sc} onClick={start} className={`${btn} bg-cyan-500 text-black disabled:opacity-50`}><Play className="h-3.5 w-3.5" /> {result ? "Try again" : "Start practice call"}</button>
          <label className="flex items-center gap-1 text-[11px] text-white/55"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Prospect talks out loud</label>
        </div>}
        {live && (
          <div className="mt-2 space-y-2">
            <div className="text-[11px] text-white/45">Goal: {sc?.goal}</div>
            <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-md bg-black/20 p-2">
              {turns.map((t, i) => <div key={i} className={`text-xs ${t.role === "rep" ? "text-cyan-200" : "text-white/85"}`}><b>{t.role === "rep" ? "You" : "Prospect"}:</b> {t.text}</div>)}
              {busy && <div className="text-xs text-white/40">Prospect is thinking…</div>}
            </div>
            <div className="flex gap-2">
              <button onClick={listen} className={`${btn} ${listening ? "bg-rose-500 text-white" : "bg-white/10 text-white"}`}>{listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}{listening ? "Stop" : "Talk"}</button>
              <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && say(draft)} placeholder="Or type what you'd say…" className="flex-1 rounded-md border border-white/10 bg-black/30 px-2 text-xs text-white" />
              <button onClick={() => say(draft)} disabled={busy} className={`${btn} bg-white/10 text-white`}><Send className="h-3.5 w-3.5" /></button>
            </div>
            <button onClick={finish} disabled={busy || turns.filter((t) => t.role === "rep").length < 2} className={`${btn} bg-emerald-500 text-black disabled:opacity-40`}>End call and score me</button>
          </div>
        )}
        {result && (
          <div className="mt-3 rounded-md border border-emerald-400/30 bg-emerald-400/5 p-2.5">
            <div className="flex items-baseline gap-2"><div className="text-2xl font-bold text-emerald-300">{result.total}</div><div className="text-xs text-white/50">out of 100</div></div>
            <div className="mt-1 grid grid-cols-5 gap-1 text-center text-[10px] text-white/55">
              {(["opener", "discovery", "objection", "compliance", "next_step"] as const).map((k) => <div key={k} className="rounded bg-white/5 p-1"><div className="text-sm font-semibold text-white">{result[k]}</div>{k === "next_step" ? "next step" : k}</div>)}
            </div>
            {result.tip && <div className="mt-2 text-xs text-white/80"><b>Try next time:</b> {result.tip}</div>}
            {result.flags?.length > 0 && <div className="mt-1 text-xs text-amber-200">Watch: {result.flags.join(" · ")}</div>}
            {(result.notes || []).length > 0 && <div className="mt-2 space-y-1.5">{(result.notes || []).map((n: any, i: number) => <div key={i} className="rounded border border-white/10 bg-white/[.03] p-2 text-xs"><div className="text-white/50">You said: <span className="text-white/75">"{n.said}"</span></div><div className="mt-0.5 text-emerald-200"><b>Try:</b> "{n.better}"</div>{n.why && <div className="mt-0.5 text-white/45">{n.why}</div>}</div>)}</div>}
          </div>
        )}
      </div>

      <div className={card}>
        <div className="flex items-center justify-between"><div className={h}>Practice Vault</div><div className="text-[11px] text-white/45">{mine.length ? `Your best: ${Math.max(...mine.map((m) => m.total || 0))}` : ""}</div></div>
        {!shown.length && <div className="mt-2 text-xs text-white/50">Your practice rounds land here with their score and recording. {canManage ? "You'll see every rep's rounds, and can share the best as team examples." : "Rounds your manager shares as team examples show up here too."}</div>}
        <div className="mt-2 space-y-1.5">
          {shown.map((v) => (
            <div key={v.id} className="rounded-md border border-white/10 p-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-white">{v.total ?? "—"}</span>
                <span className="text-white/70">{scenarioByKey(v.scenario)?.title || v.scenario}</span>
                <span className="text-white/40">{v.user_id === me ? "You" : v.rep_name || "Teammate"} · {new Date(v.created_at).toLocaleDateString()}</span>
                {v.is_example && <span className="rounded bg-amber-400/20 px-1 text-[10px] text-amber-200">Team example</span>}
                <span className="ml-auto flex gap-1">
                  <button onClick={() => setOpen(open === v.id ? null : v.id)} className="text-white/60 hover:text-white">{open === v.id ? "Hide" : "Read"}</button>
                  {v.audio_path && <button onClick={() => play(v.id)} title="Play" className="text-white/60 hover:text-white"><Play className="h-3.5 w-3.5" /></button>}
                  {canManage && <button onClick={() => markExample(v.id, !v.is_example)} title="Team example" className={v.is_example ? "text-amber-300" : "text-white/40 hover:text-amber-200"}><Star className="h-3.5 w-3.5" /></button>}
                  {(canManage || v.user_id === me) && <button onClick={() => remove(v.id)} title="Delete" className="text-white/40 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button>}
                </span>
              </div>
              {open === v.id && <div className="mt-1.5 space-y-1 border-t border-white/10 pt-1.5">
                {v.tip && <div className="text-white/75"><b>Tip:</b> {v.tip}</div>}
                {(v.score?.notes || []).length > 0 && <div className="mt-2 space-y-1.5">{(v.score?.notes || []).map((n: any, i: number) => <div key={i} className="rounded border border-white/10 bg-white/[.03] p-2 text-xs"><div className="text-white/50">You said: <span className="text-white/75">"{n.said}"</span></div><div className="mt-0.5 text-emerald-200"><b>Try:</b> "{n.better}"</div>{n.why && <div className="mt-0.5 text-white/45">{n.why}</div>}</div>)}</div>}
                {(v.transcript || []).map((t: Turn, i: number) => <div key={i} className={t.role === "rep" ? "text-cyan-200" : "text-white/70"}>{t.role === "rep" ? "Rep" : "Prospect"}: {t.text}</div>)}
              </div>}
            </div>
          ))}
        </div>
        {turns.length > 0 && result && <button onClick={() => { setTurns([]); setResult(null); }} className="mt-2 inline-flex items-center gap-1 text-[11px] text-white/50"><RotateCcw className="h-3 w-3" /> New round</button>}
      </div>
    </div>
  );
}
