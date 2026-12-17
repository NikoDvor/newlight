// Growth Studio → connections (Dec 17 2026): the client's accounts on each platform this module uses, and whether
// NewLight has access: not connected → access requested → connected (or a problem). Handle, link and notes on
// where the login lives. Logins themselves are never stored here.
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleDashed, ExternalLink, Hourglass, XCircle } from "lucide-react";
import { toast } from "sonner";
import { PLATFORM_LABEL } from "@/lib/studio";
import { listConnections, saveConnection, type Connection } from "@/lib/studioData";
import type { StudioAccess } from "@/components/studio/ModuleStudio";

const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const input = "w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white outline-none focus:border-white/30";
const STATE: Record<string, { l: string; I: any; c: string }> = {
  not_connected: { l: "Not connected", I: CircleDashed, c: "text-white/45" },
  requested: { l: "Access requested", I: Hourglass, c: "text-amber-200" },
  connected: { l: "Connected", I: CheckCircle2, c: "text-emerald-300" },
  error: { l: "Problem", I: XCircle, c: "text-red-300" },
};

export default function Connections({ clientId, platforms, access }: { clientId: string; platforms: string[]; access: StudioAccess }) {
  const [rows, setRows] = useState<Connection[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ handle: "", url: "", note: "" });
  const load = useCallback(async () => { try { setRows(await listConnections(clientId)); } catch (e: any) { toast.error(e?.message || "Couldn't load"); setRows([]); } }, [clientId]);
  useEffect(() => { setRows(null); load(); }, [load]);
  const get = (p: string) => rows?.find((r) => r.platform === p);
  const set = async (p: string, patch: Partial<Connection>) => { try { await saveConnection(clientId, p, patch); toast.success("Saved"); load(); } catch (e: any) { toast.error(e?.message || "Couldn't save"); } };
  const connected = platforms.filter((p) => get(p)?.status === "connected").length;

  return (
    <div className={`${card} p-4`}>
      <p className="mb-1 text-sm font-bold text-white">Connected accounts <span className="font-normal text-white/45">{connected}/{platforms.length}</span></p>
      <p className="mb-3 text-[11px] text-white/45">Track each account NewLight needs. Ask the client to add NewLight as a user or manager on the platform; never paste passwords here.</p>
      {rows === null ? <p className="text-sm text-white/45">Loading…</p> : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {platforms.map((p) => { const c = get(p); const s = STATE[c?.status || "not_connected"]; return (
            <div key={p} className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="flex items-center gap-2">
                <s.I className={`h-4 w-4 ${s.c}`} /><p className="flex-1 text-sm text-white">{PLATFORM_LABEL[p] || p}</p>
                {c?.url && <a href={c.url} target="_blank" rel="noreferrer" className="text-white/40 hover:text-white"><ExternalLink className="h-3.5 w-3.5" /></a>}
              </div>
              <p className={`mt-0.5 text-[11px] ${s.c}`}>{s.l}{c?.handle ? <span className="text-white/55"> · {c.handle}</span> : null}</p>
              {c?.note && <p className="mt-1 text-[11px] text-white/45">{c.note}</p>}
              {access.isStaff && (open === p ? (
                <div className="mt-2 space-y-1.5">
                  <input className={input} placeholder="Handle or account ID" value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value })} />
                  <input className={input} placeholder="Link" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
                  <input className={input} placeholder="Note (who granted access, where the login lives)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                  <div className="flex flex-wrap gap-1">{Object.entries(STATE).map(([k, v]) => (
                    <button key={k} onClick={() => { set(p, { status: k, handle: form.handle || null, url: form.url ? (/^https?:/.test(form.url) ? form.url : `https://${form.url}`) : null, note: form.note || null }); setOpen(null); }}
                      className="rounded-md border border-white/10 px-2 py-1 text-[10.5px] text-white/75 hover:bg-white/5">{v.l}</button>))}</div>
                </div>
              ) : <button onClick={() => { setOpen(p); setForm({ handle: c?.handle || "", url: c?.url || "", note: c?.note || "" }); }} className="mt-2 text-[11px] text-sky-300 hover:underline">Update</button>)}
            </div>); })}
        </div>
      )}
    </div>
  );
}
