// Dec 23 2026 (Niko): Activation Meeting (4) → Phone, texting & email → "Dialer" — how new leads are handled, calling hours,
// recording, texting, and the five advanced options (off by default; each unlocks only when its gate passes).
// Rules: src/lib/firmDialerSettings.ts (tested in src/test/firmDialerSettings.test.ts).
import { TextingSetupPanel } from "./TextingSetupPanel";
import { useState } from "react";
import { ADVANCED, advancedAllowed, setAdvanced, type DialerSettings, type AdvancedKey } from "@/lib/firmDialerSettings";
import { Lock, ShieldAlert } from "lucide-react";

const inputCls = "border-white/10 bg-white/[0.04] text-white";
const sel = `w-full rounded-md border px-3 py-2 text-sm ${inputCls}`;

import { CALL_APPS } from "@/lib/callApp";
export function DialerSetupCard({ value, onChange, firmType, by }: { value: DialerSettings; onChange: (v: DialerSettings) => void; firmType: string; by: string }) {
  const [err, setErr] = useState<Record<string, string>>({});
  const up = (p: Partial<DialerSettings>) => onChange({ ...value, ...p });
  const Toggle = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
    <button type="button" onClick={onClick} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm ${on ? "border-emerald-400/40 bg-emerald-500/10 text-white" : "border-white/10 text-white/70"}`}>
      <span>{label}</span><span className="text-xs font-semibold">{on ? "On" : "Off"}</span>
    </button>
  );
  const flip = (k: AdvancedKey) => {
    const r = setAdvanced(value, k, !value.advanced[k].on, firmType, by);
    setErr((e) => ({ ...e, [k]: r.error || "" }));
    if (!r.error) onChange(r.settings);
  };
  const setOpt = (k: AdvancedKey, p: { proof?: string; cco_signed?: boolean }) => onChange({ ...value, advanced: { ...value.advanced, [k]: { ...value.advanced[k], ...p } } });

  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-white/60">Dialer</p>
      <p className="mt-0.5 text-[11px] text-white/45">How their team works new leads. Defaults are set for this firm type; change anything they ask for.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-white/60">New leads go to
          <select className={sel} value={value.routing} onChange={(e) => up({ routing: e.target.value as any })}>
            <option value="owner" className="bg-[hsl(220,35%,12%)]">One owner per source</option>
            <option value="round_robin" className="bg-[hsl(220,35%,12%)]">Round robin across salespeople</option>
            <option value="claim" className="bg-[hsl(220,35%,12%)]">A shared list salespeople claim from</option>
          </select></label>
        <label className="text-xs text-white/60">Who sees which leads
          <select className={sel} value={value.lead_visibility || "own"} onChange={(e) => up({ lead_visibility: e.target.value as any })}>
            <option value="own" className="bg-[hsl(220,35%,12%)]">Each salesperson sees only their own leads</option>
            <option value="team" className="bg-[hsl(220,35%,12%)]">Every salesperson sees the whole team's leads</option>
          </select>
          <span className="mt-1 block text-[10.5px] text-white/40">Owners and managers always see everything. Unclaimed leads on a shared list stay visible so they can be claimed.</span></label>
        <label className="text-xs text-white/60">Calls open in
          <select className={sel} value={value.call_app || "phone"} onChange={(e) => up({ call_app: e.target.value as any })}>
            {CALL_APPS.map((c) => <option key={c.k} value={c.k} className="bg-[hsl(220,35%,12%)]">{c.l}</option>)}
          </select>
          <span className="mt-1 block text-[10.5px] text-white/40">{CALL_APPS.find((c) => c.k === (value.call_app || "phone"))?.help} They can change it later on the Dialer ("Call with").</span></label>
        <label className="text-xs text-white/60">Speed goal (minutes to first call)
          <input type="number" min={1} max={120} className={sel} value={value.speed_goal_minutes} onChange={(e) => up({ speed_goal_minutes: Math.max(1, Number(e.target.value) || 5) })} /></label>
        <label className="text-xs text-white/60">Reassign if untouched after (minutes)
          <input type="number" min={2} max={240} className={sel} value={value.reassign_minutes} onChange={(e) => up({ reassign_minutes: Math.max(2, Number(e.target.value) || 15) })} /></label>
        <label className="text-xs text-white/60">Cadence
          <div className="flex gap-2"><input type="number" min={1} max={12} className={sel} value={value.cadence.attempts} onChange={(e) => up({ cadence: { ...value.cadence, attempts: Number(e.target.value) || 6 } })} /><span className="self-center text-white/50">calls over</span><input type="number" min={1} max={60} className={sel} value={value.cadence.days} onChange={(e) => up({ cadence: { ...value.cadence, days: Number(e.target.value) || 14 } })} /><span className="self-center text-white/50">days</span></div></label>
        <label className="text-xs text-white/60">Calling hours start (their time)
          <input className={sel} value={value.calling_start} onChange={(e) => up({ calling_start: e.target.value })} /></label>
        <label className="text-xs text-white/60">Calling hours end (their time)
          <input className={sel} value={value.calling_end} onChange={(e) => up({ calling_end: e.target.value })} /></label>
        <label className="text-xs text-white/60">Calls to people outside the rep's licensed states
          <select className={sel} value={value.out_of_state} onChange={(e) => up({ out_of_state: e.target.value as any })}>
            <option value="block" className="bg-[hsl(220,35%,12%)]">Block the call</option>
            <option value="warn" className="bg-[hsl(220,35%,12%)]">Warn only</option>
          </select></label>
      </div>
      <p className="mt-2 text-[11px] text-white/40">Never more than 3 calls per number per day, and the stricter of these hours or the lead's state rule always wins.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Toggle on={value.alerts.in_app} onClick={() => up({ alerts: { ...value.alerts, in_app: !value.alerts.in_app } })} label="New-lead alert in the app" />
        <Toggle on={value.alerts.email} onClick={() => up({ alerts: { ...value.alerts, email: !value.alerts.email } })} label="New-lead alert by email" />
        <Toggle on={value.alerts.sms} onClick={() => up({ alerts: { ...value.alerts, sms: !value.alerts.sms } })} label="New-lead alert by text (to the rep)" />
        <Toggle on={value.after_hours_queue} onClick={() => up({ after_hours_queue: !value.after_hours_queue })} label="After-hours leads wait for the morning" />
        <Toggle on={value.auto_first_email} onClick={() => up({ auto_first_email: !value.auto_first_email })} label="Send their approved first email right away" />
        <Toggle on={!!value.in_app_calling} onClick={() => up({ in_app_calling: !value.in_app_calling })} label="In-app calling (call from the browser; NewLight sets up the firm's calling number)" />
        <Toggle on={!!value.ai_recordings} onClick={() => up({ ai_recordings: !value.ai_recordings })} label="AI call notes (recorded calls 30s+: summary, front-desk notes, money mentioned, opt-outs). A few cents per call. Broker-dealer and hybrid firms: needs your compliance officer" />
        <Toggle on={!!value.practice_bot} onClick={() => up({ practice_bot: !value.practice_bot, practice_daily_cap: value.practice_daily_cap || 20 })} label={`Practice prospect (reps rehearse calls with an AI prospect; rounds saved to the Practice Vault for the rep and managers) · ${value.practice_daily_cap || 20} rounds per rep per day`} />
        <Toggle on={value.record_calls} onClick={() => up({ record_calls: !value.record_calls })} label="Record calls (with the recording notice)" />
        <Toggle on={value.texting_allowed} onClick={() => up({ texting_allowed: !value.texting_allowed })} label="Texting (only leads who said yes; needs archiving + carrier registration)" />
        {value.texting_allowed && <div className="sm:col-span-2"><TextingSetupPanel value={value.texting || {}} onChange={(t) => up({ texting: t })} firmType={firmType} /></div>}
        {firmType === "insurance" && <Toggle on={value.medicare_gate} onClick={() => up({ medicare_gate: !value.medicare_gate })} label="Medicare: only leads who asked to be contacted" />}
      </div>

      <div className="mt-5 rounded-lg border border-[hsla(38,95%,60%,.3)] bg-[hsla(38,95%,50%,.05)] p-3">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[hsl(38,95%,65%)]"><ShieldAlert className="h-3.5 w-3.5" /> Advanced options (off unless they qualify)</p>
        <div className="mt-2 space-y-2">
          {ADVANCED.map((a) => {
            const o = value.advanced[a.k];
            const gate = advancedAllowed(a.k, firmType, { ...o, on: true });
            return (
              <div key={a.k} className="rounded-lg border border-white/10 p-2.5">
                <div className="flex items-center gap-2">
                  <p className="flex-1 text-sm font-semibold text-white">{a.label}</p>
                  <button type="button" onClick={() => flip(a.k)} className={`rounded-md px-2.5 py-1 text-xs font-semibold ${o.on ? "bg-emerald-600 text-white" : "border border-white/15 text-white/70"}`}>
                    {o.on ? "On" : gate.ok ? "Turn on" : <span className="inline-flex items-center gap-1"><Lock className="h-3 w-3" /> Locked</span>}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-white/55">{a.risk}</p>
                <p className="mt-0.5 text-[11px] text-white/40">Needs: {a.needs}</p>
                {(a.k === "ai_voice" || a.k === "voicemail_drop") && <input placeholder="Where written consent is captured (e.g. website form checkbox)" className={`mt-1.5 ${sel} text-xs`} value={o.proof || ""} onChange={(e) => setOpt(a.k, { proof: e.target.value })} />}
                {(a.k === "ai_voice" || a.k === "voicemail_drop" || a.k === "ai_coaching") && (firmType === "advisor" || firmType === "hybrid") && (
                  <label className="mt-1.5 flex items-center gap-2 text-[11px] text-white/60"><input type="checkbox" checked={!!o.cco_signed} onChange={(e) => setOpt(a.k, { cco_signed: e.target.checked })} /> CCO has signed off in writing</label>
                )}
                {o.on && o.at && <p className="mt-1 text-[10px] text-white/35">Turned on {new Date(o.at).toLocaleDateString()}</p>}
                {err[a.k] && <p className="mt-1 text-[11px] text-[hsl(0,85%,70%)]">{err[a.k]}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
