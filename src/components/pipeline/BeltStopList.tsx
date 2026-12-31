import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDown, Loader2, Phone, X } from "lucide-react";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import { loadStopList, type StopRow } from "@/lib/beltLists";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";

/**
 * Under the live belt: today's list for the tapped stop. Late rows first, in red.
 * Open → the lead's profile (log outcome, rebook, Forms, notes) or the client file. Call → dials the lead.
 */
const TONE: Record<string, string> = {
  late: "text-red-300 bg-red-500/10", ok: "text-emerald-300 bg-emerald-500/10", info: "text-white/60 bg-white/[0.06]",
};

export default function BeltStopList({ stop, title, color, repUserId, jumpTo, onClose, onChanged, loader }: {
  stop: string; title: string; color: string; repUserId?: string; jumpTo?: string; onClose: () => void; onChanged: () => void;
  loader?: (stop: string, repUserId?: string) => Promise<StopRow[]>;
}) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<StopRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [lead, setLead] = useState<string | null>(null);
  const seq = useRef(0);
  const load = useCallback(() => {
    const n = ++seq.current;
    setFailed(false);
    (loader || loadStopList)(stop, repUserId)
      .then((r) => { if (n === seq.current) setRows(r); })
      .catch(() => { if (n === seq.current) { setRows([]); setFailed(true); } });
  }, [stop, repUserId, loader]);
  // Live: re-read within seconds of a change to the sales data (realtime).
  useLiveRefresh(load, ["nl_bdr_leads", "bdr_calendar_events", "bdr_meeting_outcomes", "crm_deals", "nl_billing_schedule", "nl_bdr_dial_log"], { fallbackMs: 600_000 });
  useEffect(() => { setRows(null); load(); const t = setInterval(() => { if (!document.hidden) load(); }, 120_000); return () => clearInterval(t); }, [load]);

  const late = rows?.filter((r) => r.tone === "late").length || 0;
  const empty = stop === "handoff"
    ? "Nothing here today."
    : "Nothing here today.";

  return (
    <div className="border-t border-white/10 px-4 pb-4 pt-3" style={{ borderTopColor: color }}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
        <p className="text-sm font-semibold text-white">{title}</p>
        {rows && <span className="text-xs text-white/45">{rows.length} {rows.length === 1 ? "item" : "items"}{late ? <span className="text-red-300"> · {late} late</span> : null}</span>}
        <div className="ml-auto flex items-center gap-1">
          {jumpTo && (
            <button type="button" onClick={() => document.getElementById(jumpTo)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-white/55 hover:bg-white/10 hover:text-white">
              <ArrowDown className="h-3 w-3" /> More below
            </button>
          )}
          <button type="button" onClick={onClose} className="rounded-md p-1 text-white/45 hover:bg-white/10 hover:text-white" aria-label="Close list"><X className="h-4 w-4" /></button>
        </div>
      </div>

      {!rows ? <div className="grid place-items-center py-6"><Loader2 className="h-4 w-4 animate-spin text-white/40" /></div>
        : failed ? <p className="py-4 text-center text-sm text-red-300">Couldn't load this list. Try again in a moment.</p>
        : rows.length === 0 ? <p className="py-4 text-center text-sm text-white/45">{empty}</p>
        : (
          <ul className="max-h-[360px] divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10">
            {rows.map((r) => (
              <li key={r.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm text-white">{r.title}{r.detail && <span className="text-white/45"> · {r.detail}</span>}</p>
                  <p className="text-[11px] text-white/45">{[r.when, r.who].filter(Boolean).join(" · ")}</p>
                </div>
                {r.state && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[r.tone || "info"]}`}>{r.state}</span>}
                <div className="flex shrink-0 gap-1">
                  {r.phone && (
                    <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] text-white/75 hover:bg-white/10">
                      <Phone className="h-3 w-3" /> Call
                    </a>
                  )}
                  {(r.leadId || r.href) && (
                    <button type="button" onClick={() => (r.leadId ? setLead(r.leadId) : navigate(r.href!))}
                      className="rounded-md bg-[hsla(211,96%,60%,.2)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[hsla(211,96%,60%,.3)]">
                      Open
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      <CustomerProfilePanel open={!!lead} onOpenChange={(o) => { if (!o) { setLead(null); load(); onChanged(); } }} leadId={lead} onUpdated={() => { load(); onChanged(); }} />
    </div>
  );
}
