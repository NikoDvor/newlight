// The in-app call bar (Dec 23 2026, Niko): fixed at the bottom of the Dialer while a call is on. src/lib/softphone.ts.
import { useEffect, useState } from "react";
import { Phone, PhoneOff, Mic, MicOff, Grid3x3, X } from "lucide-react";
import { subscribeCall, hangUp, toggleMute, sendDigit, dismissCall, type CallInfo } from "@/lib/softphone";
import { consentScript } from "@/lib/recordingConsent";

const LABEL: Record<string, string> = { preparing: "Checking…", connecting: "Connecting…", ringing: "Ringing…", in_call: "On the call", ended: "Call ended", error: "Couldn't call" };

export function CallBar({ firmName }: { firmName?: string }) {
  const [c, setC] = useState<CallInfo>({ state: "idle" });
  const [pad, setPad] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => subscribeCall(setC), []);
  useEffect(() => { if (c.state !== "in_call") return; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [c.state]);
  if (c.state === "idle") return null;
  const secs = c.startedAt ? Math.floor((Date.now() - c.startedAt) / 1000) : 0;
  const live = ["connecting", "ringing", "in_call"].includes(c.state);
  return (
    <div className="fixed inset-x-0 bottom-3 z-50 mx-auto w-[min(96vw,560px)] rounded-2xl border border-white/15 bg-[hsl(220,40%,10%)]/95 p-3 shadow-2xl backdrop-blur">
      <div className="flex items-center gap-3">
        <span className={`flex h-9 w-9 items-center justify-center rounded-full ${c.state === "error" ? "bg-rose-500/20" : "bg-emerald-500/20"}`}><Phone className={`h-4 w-4 ${c.state === "error" ? "text-rose-300" : "text-emerald-300"}`} /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{c.leadName || "Lead"}</p>
          <p className="text-[11px] text-white/55">{LABEL[c.state]}{c.state === "in_call" ? ` · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : ""}{c.from ? ` · from ${c.from}` : ""}{c.record ? " · recording" : ""}</p>
        </div>
        {live && <button onClick={() => setPad(!pad)} className="rounded-full border border-white/15 p-2 text-white/80" title="Keypad"><Grid3x3 className="h-4 w-4" /></button>}
        {live && <button onClick={toggleMute} className="rounded-full border border-white/15 p-2 text-white/80" title={c.muted ? "Unmute" : "Mute"}>{c.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>}
        {live ? <button onClick={hangUp} className="rounded-full bg-rose-600 p-2 text-white" title="Hang up"><PhoneOff className="h-4 w-4" /></button>
          : <button onClick={dismissCall} className="rounded-full border border-white/15 p-2 text-white/70" title="Close"><X className="h-4 w-4" /></button>}
      </div>
      {c.error && <p className="mt-2 text-[12px] text-rose-300">{c.error}</p>}
      {!!c.warnings?.length && <p className="mt-2 text-[11px] text-amber-300">{c.warnings.join(" · ")}</p>}
      {c.record && c.consentNeed === "all_party" && live && <p className="mt-2 rounded-lg bg-white/5 p-2 text-[11px] text-white/70">Their state needs everyone's agreement to record. They'll hear a short notice; also say: "{consentScript(firmName || "our firm")}"</p>}
      {pad && live && (
        <div className="mt-2 grid grid-cols-3 gap-1.5">{"123456789*0#".split("").map((d) => <button key={d} onClick={() => sendDigit(d)} className="rounded-lg bg-white/5 py-2 text-sm text-white hover:bg-white/10">{d}</button>)}</div>
      )}
    </div>
  );
}
