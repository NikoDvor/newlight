// In-app calling in the browser (Dec 23 2026, Niko). One Twilio Device per tab, loaded only when someone calls.
// Every call: voice-call "prepare" (server check + one-time ticket) → Device.connect({ ticket }) → voice-twiml dials.
// The Dialer falls back to the phone's own dialer (tel:) when calling isn't ready for the account.
import { supabase } from "@/integrations/supabase/client";

export type CallState = "idle" | "preparing" | "connecting" | "ringing" | "in_call" | "ended" | "error";
export interface CallInfo { state: CallState; leadName?: string; to?: string; from?: string; startedAt?: number; muted?: boolean; warnings?: string[]; record?: boolean; consentNeed?: string | null; error?: string; callId?: string }

let device: any = null; let tokenExp = 0; let current: any = null;
let info: CallInfo = { state: "idle" };
const subs = new Set<(i: CallInfo) => void>();
const set = (p: Partial<CallInfo>) => { info = { ...info, ...p }; subs.forEach((f) => f(info)); };
export const subscribeCall = (f: (i: CallInfo) => void) => { subs.add(f); f(info); return () => { subs.delete(f); }; };
export const callInfo = () => info;

async function fn(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("voice-call", { body });
  if (error) {
    let msg = error.message; let extra: any = null;
    try { extra = await (error as any).context?.json?.(); if (extra?.error) msg = extra.error; } catch { /* plain error */ }
    const e = new Error(msg) as Error & { reasons?: string[] }; e.reasons = extra?.reasons; throw e;
  }
  return data;
}

async function getDevice(clientId: string | null) {
  if (device && Date.now() < tokenExp - 60_000) return device;
  const { token, ttl } = await fn({ action: "token", client_id: clientId });
  const { Device } = await import("@twilio/voice-sdk");
  if (device) { device.updateToken(token); }
  else {
    device = new Device(token, { codecPreferences: ["opus", "pcmu"] as any, closeProtection: "A call is in progress. Leave anyway?" });
    device.on("error", (e: any) => set({ state: "error", error: e?.message || "Calling error" }));
  }
  tokenExp = Date.now() + (ttl || 3600) * 1000;
  return device;
}

/** Start an in-app call to a lead. Resolves once the call is placed (or refused, with reasons). */
export async function startCall(o: { leadId: string; leadName?: string; clientId: string | null; to?: string | null }) {
  if (current) throw new Error("You're already on a call");
  set({ state: "preparing", leadName: o.leadName, warnings: [], error: undefined, muted: false, startedAt: undefined });
  try {
    const prep = await fn({ action: "prepare", lead_id: o.leadId, client_id: o.clientId, to: o.to || null });
    set({ to: undefined, from: prep.from, warnings: prep.warnings || [], record: !!prep.record, consentNeed: prep.consent_need, callId: prep.call_id, state: "connecting" });
    const dev = await getDevice(o.clientId);
    current = await dev.connect({ params: { ticket: prep.ticket } });
    current.on("ringing", () => set({ state: "ringing" }));
    current.on("accept", () => set({ state: "in_call", startedAt: Date.now() }));
    const end = () => { current = null; set({ state: "ended" }); setTimeout(() => { if (info.state === "ended") set({ state: "idle" }); }, 4000); };
    current.on("disconnect", end); current.on("cancel", end); current.on("reject", end);
    current.on("error", (e: any) => { current = null; set({ state: "error", error: e?.message || "Call failed" }); });
    return prep;
  } catch (e: any) {
    current = null;
    set({ state: "error", error: e?.reasons?.length ? `${e.message}: ${e.reasons.join(" · ")}` : e?.message || "Couldn't start the call" });
    throw e;
  }
}
export const hangUp = () => { try { current?.disconnect(); } catch { /* gone */ } };
export const toggleMute = () => { if (!current) return; const m = !current.isMuted(); current.mute(m); set({ muted: m }); };
export const sendDigit = (d: string) => { try { current?.sendDigits(d); } catch { /* not in call */ } };
export const dismissCall = () => { if (!current) set({ state: "idle", error: undefined }); };

/** Is in-app calling ready for this account (null = NewLight's own Dialer)? Cached per account for the session. */
const ready = new Map<string, Promise<{ ready: boolean; caller_id?: string; record?: boolean }>>();
export function voiceStatus(clientId: string | null) {
  const k = clientId || "nl";
  if (!ready.has(k)) ready.set(k, (supabase as any).rpc("voice_status_for_me", { p_client_id: clientId }).then(({ data }: any) => data || { ready: false }).catch(() => ({ ready: false })));
  return ready.get(k)!;
}
export const resetVoiceStatus = () => ready.clear();
