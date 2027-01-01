import { useEffect, useState } from "react";
import { CalendarClock, ChevronDown, ChevronRight, Download, Loader2, RefreshCw } from "lucide-react";
import { downloadDoc } from "@/lib/periodReport";
import { loadReview, reviewDoc, type Review } from "@/lib/weeklyReview";
import { WeeklyReportBody } from "@/components/service/WeeklyReportBody";

/**
 * "This week's reviews" (Dec 23 2026, Niko): the 10-section weekly review for every live sub-account, built from live
 * data for the window ending at each client's weekly check-in (src/lib/weeklyReview.ts). Jordan opens one, walks the
 * client through it, and can download it as an editable draft for the normal report upload/send flow below.
 */
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";

export function WeeklyReviews({ clients, fixedClientId, canEdit = true }: { clients: { id: string; name: string }[]; fixedClientId?: string; canEdit?: boolean }) {
  const list = fixedClientId ? clients.filter((c) => c.id === fixedClientId) : clients;
  const [open, setOpen] = useState<string | null>(fixedClientId || null);
  const [reviews, setReviews] = useState<Record<string, Review | "loading" | "error">>({});
  const load = async (id: string, name: string) => {
    setReviews((r) => ({ ...r, [id]: "loading" }));
    try { const rv = await loadReview({ clientId: id, clientName: name }); setReviews((r) => ({ ...r, [id]: rv })); }
    catch { setReviews((r) => ({ ...r, [id]: "error" })); }
  };
  // Load each client's period/glance lazily: the open one first, the rest a few at a time.
  useEffect(() => {
    let stop = false;
    (async () => { for (const c of list) { if (stop) return; if (!reviews[c.id]) await load(c.id, c.name); } })();
    return () => { stop = true; };
  }, [list.map((c) => c.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const sorted = [...list].sort((a, b) => {
    const ra = reviews[a.id], rb = reviews[b.id];
    const ta = typeof ra === "object" ? ra.period.checkinAt || "9" : "9", tb = typeof rb === "object" ? rb.period.checkinAt || "9" : "9";
    return ta.localeCompare(tb) || a.name.localeCompare(b.name);
  });

  return (
    <div className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 text-xl font-semibold text-white"><CalendarClock className="h-5 w-5" />Weekly reports</h2>
          <p className="text-sm text-white/60">The weekly meeting report for each live account: live numbers for the week ending at their weekly check-in, with notes, the agenda and content to approve. Save it to the vault after the meeting.</p>
        </div>
      </div>
      {!list.length && <p className="py-4 text-center text-sm text-white/45">No live sub-accounts yet.</p>}
      <div className="space-y-2">
        {sorted.map((c) => {
          const r = reviews[c.id];
          const isOpen = open === c.id;
          return (
            <div key={c.id} className="rounded-xl border border-white/10 bg-white/[0.02]">
              <div className="flex flex-wrap items-center gap-2 p-3">
                <button onClick={() => setOpen(isOpen ? null : c.id)} className="inline-flex min-w-0 flex-1 items-center gap-2 text-left">
                  {isOpen ? <ChevronDown className="h-4 w-4 text-white/50" /> : <ChevronRight className="h-4 w-4 text-white/50" />}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-white">{c.name}</span>
                    <span className="block truncate text-[11px] text-white/45">{r === "loading" || !r ? "Building…" : r === "error" ? "Couldn't build" : r.period.label}</span>
                  </span>
                </button>
                {typeof r === "object" && <span className="hidden max-w-[360px] truncate text-[11px] text-white/55 md:block">{shownSections(r)[0]?.lines[0]}</span>}
                <button title="Rebuild" onClick={() => load(c.id, c.name)} className="rounded-lg p-1.5 text-white/40 hover:text-white"><RefreshCw className={`h-3.5 w-3.5 ${r === "loading" ? "animate-spin" : ""}`} /></button>
                <button disabled={typeof r !== "object"} onClick={() => typeof r === "object" && downloadDoc(reviewDoc({ ...r, sections: shownSections(r) }), r.title)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-white/80 hover:bg-white/5 disabled:opacity-40"><Download className="h-3.5 w-3.5" />Draft</button>
              </div>
              {isOpen && (r === "loading" || !r) && <div className="inline-flex items-center gap-2 px-4 pb-4 text-sm text-white/60"><Loader2 className="h-4 w-4 animate-spin" />Building the review…</div>}
              {isOpen && r === "error" && <p className="px-4 pb-4 text-sm text-red-300">Couldn't build this review. Try rebuild.</p>}
              {isOpen && typeof r === "object" && <WeeklyReportBody clientId={c.id} firmName={c.name} review={r} sections={shownSections(r)} canEdit={canEdit} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Dec 30 2026 (Niko): the review leaves out "Week at a glance" and "What NewLight did" (sections 1 and 2). */
function shownSections(r: { sections: { n: number; key: string; title: string; stats: any[]; lines: string[] }[] }) {
  return r.sections.filter((s) => s.key !== "glance" && s.key !== "did");
}
