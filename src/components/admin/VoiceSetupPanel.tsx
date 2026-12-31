// In-app calling setup (Dec 23 2026, Niko) — NewLight admins. clientId null = NewLight's own Dialer, else one firm.
// Talks to the voice-setup edge function; Twilio key material never reaches the browser after it's saved.
import { useCallback, useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { resetVoiceStatus } from "@/lib/softphone";

const inp = "rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white placeholder:text-white/35";
async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("voice-setup", { body });
  if (error) { let m = error.message; try { const j = await (error as any).context?.json?.(); if (j?.error) m = j.error; } catch { /* plain */ } throw new Error(m); }
  return data;
}

export function VoiceSetupPanel({ clientId, title }: { clientId: string | null; title?: string }) {
  const { isAdmin } = useWorkspace();
  const [st, setSt] = useState<{ configured: boolean; app: boolean; numbers: { id: string; phone: string; client_id: string | null; label: string | null }[] } | null>(null);
  const [needKey, setNeedKey] = useState(false);
  const [keySid, setKeySid] = useState(""); const [keySecret, setKeySecret] = useState("");
  const [ac, setAc] = useState(""); const [found, setFound] = useState<{ phone: string; locality: string; region: string }[]>([]);
  const [existing, setExisting] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => call({ action: "status" }).then(setSt).catch((e) => toast.error(e.message)), []);
  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);
  if (!isAdmin) return null;
  const mine = (st?.numbers || []).filter((n) => (n.client_id || null) === clientId);
  const run = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try { const d = await call(body); if (d?.need_key) { setNeedKey(true); toast.message(d.error); } else { toast.success(ok); setNeedKey(false); } resetVoiceStatus(); await load(); return d; }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-white"><Phone className="h-4 w-4" /> {title || "In-app calling"}</p>
        <p className="mt-1 text-[12px] text-white/55">Salespeople call from the browser with this number as caller ID. Firm accounts call without restrictions; NewLight's own calls only show timing warnings. Twilio cost: about $1.15 a month per number, about 1.8¢ a minute, plus 0.25¢ a minute when recorded.</p>
      </div>
      {!st ? <p className="text-xs text-white/45">Loading…</p> : !st.configured ? (
        <div className="space-y-2">
          <p className="text-[12px] text-amber-300/90">One-time setup for all of NewLight: creates the calling app and key in NewLight's Twilio account.</p>
          {!needKey && !st.app ? <button disabled={busy} onClick={() => run({ action: "setup" }, "Calling is set up")} className="rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Set up in-app calling</button> : (
            <div className="grid gap-2 sm:grid-cols-3">
              <input className={inp} placeholder="API key SID (SK…)" value={keySid} onChange={(e) => setKeySid(e.target.value)} />
              <input className={inp} type="password" autoComplete="off" placeholder="API key secret" value={keySecret} onChange={(e) => setKeySecret(e.target.value)} />
              <button disabled={busy} onClick={async () => { await run({ action: "save_key", api_key_sid: keySid, api_key_secret: keySecret }, "Key saved"); setKeySecret(""); }} className="rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white">Save key</button>
              <p className="sm:col-span-3 text-[11px] text-white/45">Twilio console → Account → API keys → Create API key (Standard). The secret is kept on the server only.</p>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="text-[12px] text-white/75">{mine.length ? mine.map((n) => (
            <div key={n.id} className="flex items-center justify-between py-1"><span className="font-mono">{n.phone}</span>
              <button disabled={busy} onClick={() => window.confirm(`Stop using ${n.phone} for calling? (It stays on the Twilio account.)`) && run({ action: "remove", id: n.id }, "Removed")} className="text-[11px] text-white/45 underline">Stop using</button></div>
          )) : <p className="text-white/50">No calling number yet.</p>}</div>
          <div className="flex flex-wrap gap-2">
            <input className={`${inp} w-28`} placeholder="Area code" value={ac} onChange={(e) => setAc(e.target.value)} inputMode="numeric" />
            <button disabled={busy} onClick={async () => { const d = await run({ action: "search", area_code: ac }, "Numbers found"); setFound(d?.numbers || []); }} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85">Find numbers</button>
            <input className={`${inp} w-44`} placeholder="Or a number we own" value={existing} onChange={(e) => setExisting(e.target.value)} />
            <button disabled={busy || !existing} onClick={() => run({ action: "use_existing", phone: existing, client_id: clientId }, "Number added")} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85">Use it</button>
          </div>
          {found.length > 0 && <div className="divide-y divide-white/5 text-[12px]">{found.map((n) => (
            <div key={n.phone} className="flex items-center justify-between py-1.5"><span className="text-white/80"><span className="font-mono">{n.phone}</span> <span className="text-white/45">{n.locality}, {n.region}</span></span>
              <button disabled={busy} onClick={() => window.confirm(`Buy ${n.phone} for about $1.15 a month (billed by Twilio to NewLight)?`) && run({ action: "buy", phone: n.phone, client_id: clientId, confirm: true }, "Number bought").then(() => setFound([]))} className="rounded-lg bg-[hsl(211,96%,56%)] px-2.5 py-1 text-[11px] font-semibold text-white">Buy</button></div>
          ))}</div>}
          {clientId && <p className="text-[11px] text-white/45">The firm also needs "In-app calling" switched on in Form 4 → Dialer.</p>}
        </>
      )}
    </div>
  );
}
