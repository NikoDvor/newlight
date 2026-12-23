import { useMemo, useState } from "react";
import { ClipboardPaste, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { parsePaste, pasteWhyNow, type PasteKind, type PastedRow } from "@/lib/pasteJobs";
import { PLATFORMS, type Platform } from "@/lib/signalSources";

/**
 * Paste a list (Dec 23 2026, Niko): CFP Board, Indeed or LinkedIn results copied by hand with Mike's filters on.
 * Read in the browser (no AI, no usage), checked in a preview, then imported with firm_signal_paste: a firm already
 * in his dialer or waiting list gets the post stacked on it (flagged as found on two platforms); a new firm without a
 * phone waits for that night's AdvizorPro pull to find its CRD and number, then becomes callable.
 */
const SOURCES: { k: string; l: string; platform: Platform; kind: PasteKind; hint: string }[] = [
  { k: "cfp", l: "CFP Board jobs", platform: "cfp_board", kind: "jobs", hint: "careers.cfp.net search results, copied with your filters on." },
  { k: "indeed", l: "Indeed jobs", platform: "indeed", kind: "jobs", hint: "Indeed search results (title, company, location, pay, posted)." },
  { k: "li-jobs", l: "LinkedIn jobs", platform: "linkedin", kind: "jobs", hint: "LinkedIn job search results." },
  { k: "li-people", l: "LinkedIn people", platform: "linkedin", kind: "people", hint: "LinkedIn or Recruiter people search results (name, title at firm, location)." },
];

export function PasteListPanel({ clientId, onImported }: { clientId: string; onImported?: () => void }) {
  const [src, setSrc] = useState(SOURCES[0].k);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<PastedRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const s = SOURCES.find((x) => x.k === src)!;
  const read = () => { const r = parsePaste(text, s.kind); setRows(r); if (!r.length) toast.error("Couldn't find any rows in that paste. Copy the whole results list and try again."); };
  const importIt = async () => {
    if (!rows?.length) return;
    setBusy(true);
    const payload = rows.map((r) => ({ ...r, why_now: pasteWhyNow(r, s.platform) }));
    const { data, error } = await (supabase as any).rpc("firm_signal_paste", { p_client_id: clientId, p_origin: s.platform, p_rows: payload });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    const d = data || {};
    toast.success(`${PLATFORMS.find((p) => p.k === s.platform)?.l}: ${d.added || 0} ready to call · ${d.needs_phone || 0} waiting for tonight's AdvizorPro lookup · ${(d.stacked_on_dialer_leads || 0) + (d.stacked_on_waiting || 0)} already leads (flagged)`);
    setRows(null); setText(""); onImported?.();
  };
  const preview = useMemo(() => rows?.slice(0, 200) || [], [rows]);
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="inline-flex items-center gap-2 text-sm font-semibold text-white"><ClipboardPaste className="h-4 w-4" />Paste a list</p>
      <p className="mt-1 text-[12px] text-white/55">Copy a results page from CFP Board, Indeed or LinkedIn (with your filters on) and paste it here. Nothing is scraped and no Claude usage is used. Leads already in your lists are flagged, not added twice.</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {SOURCES.map((x) => <button key={x.k} onClick={() => { setSrc(x.k); setRows(null); }} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${src === x.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/55"}`}>{x.l}</button>)}
      </div>
      <p className="mt-1 text-[11px] text-white/40">{s.hint}</p>
      {!rows && <>
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the results here…" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1.5 text-[12px] text-white placeholder:text-white/30" />
        <button disabled={!text.trim()} onClick={read} className="mt-2 rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Read the list</button>
      </>}
      {rows && <div className="mt-2">
        <p className="text-[12px] text-white/70">{rows.length} {s.kind === "jobs" ? "job posts" : "people"} found. Remove any you don't want, then import.</p>
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-white/10">
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-[hsl(218,42%,12%)] text-left text-[10.5px] uppercase tracking-wider text-white/45"><tr><th className="px-2 py-1">{s.kind === "jobs" ? "Firm" : "Person"}</th><th className="px-2">{s.kind === "jobs" ? "Job" : "Title / firm"}</th><th className="px-2">Where</th><th className="px-2">{s.kind === "jobs" ? "Pay · posted" : ""}</th><th /></tr></thead>
            <tbody>{preview.map((r, i) => (
              <tr key={i} className="border-t border-white/[0.06]">
                <td className="px-2 py-1 font-semibold text-white">{r.name}</td>
                <td className="px-2 text-white/75">{r.title}{r.contact_name ? ` · ${r.contact_name}` : ""}</td>
                <td className="px-2 text-white/60">{[r.city, r.state].filter(Boolean).join(", ") || (r.remote ? "Remote" : "—")}</td>
                <td className="px-2 text-white/50">{[r.pay, r.posted].filter(Boolean).join(" · ")}</td>
                <td className="px-1"><button aria-label="Remove" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="text-white/40 hover:text-white"><Trash2 className="h-3.5 w-3.5" /></button></td>
              </tr>))}</tbody>
          </table>
        </div>
        <div className="mt-2 flex gap-2">
          <button disabled={busy || !rows.length} onClick={importIt} className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(211,96%,56%)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">{busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Import {rows.length}</button>
          <button onClick={() => setRows(null)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/75">Back</button>
        </div>
      </div>}
    </div>
  );
}
