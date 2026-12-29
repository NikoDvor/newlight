// Header search (Dec 28 2026, Niko): "where is…" answers by keywords and questions, over the pages this person can
// open (their sidebar) and the guide entries for them. Typos and everyday words work ("add teammate" → invite).
// Take me there opens the page; Show me opens it and lights up the exact spot. Rules: src/lib/guide/search.ts.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, FileText, HelpCircle, MapPin, Search, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useGuideNav, startTour } from "@/lib/guide/store";
import { searchGuide, type SearchHit } from "@/lib/guide/search";
import { catalogFor } from "@/lib/guide/catalog";
import { scopedText } from "@/lib/firmAdminNav";

const EXAMPLES: Record<string, string[]> = {
  admin: ["activate a client", "close rate", "app errors", "commission owed", "log in as a user"],
  employee: ["pull leads", "connect zoom", "log a call", "my close rate", "booking link"],
  firm: ["invite a teammate", "calling hours", "change our logo", "export for an exam", "booking link"],
};

export function GuideSearch({ variant = "admin" }: { variant?: "admin" | "employee" }) {
  const navigate = useNavigate();
  const { nav, portal } = useGuideNav();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const catalog = useMemo(() => (portal ? catalogFor(portal) : []), [portal]);
  const hits = useMemo(() => (q.trim() ? searchGuide(q, nav, catalog, scopedText) : []), [q, nav, catalog]);
  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const go = (h: SearchHit, show: boolean) => {
    setOpen(false); setQ("");
    if (show) startTour({ mode: "page", path: h.url, step: h.step || 0 });
    else navigate(h.url);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!hits.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); go(hits[sel], e.shiftKey); }
  };
  const dark = variant === "admin";
  const Icon = (h: SearchHit) => (h.kind === "answer" ? HelpCircle : h.kind === "section" ? MapPin : FileText);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Search: where is…" title="Search (⌘K)"
        className={dark
          ? "flex h-9 items-center gap-2 rounded-xl px-2 text-white/60 transition-colors hover:bg-white/10 hover:text-white md:w-56 md:border md:border-white/10 md:bg-white/[0.04] md:px-3"
          : "flex h-9 items-center gap-2 rounded-md px-2 text-muted-foreground hover:bg-accent md:w-56 md:border md:px-3"}>
        <Search className="h-4 w-4 shrink-0" />
        <span className="hidden truncate text-xs md:inline">Where is…? Ask anything</span>
        <kbd className="ml-auto hidden rounded border border-white/15 px-1 text-[10px] text-white/40 lg:inline">⌘K</kbd>
      </button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(""); }}>
        <DialogContent className="max-w-xl gap-0 overflow-hidden border-white/10 bg-[hsl(222,42%,8%)] p-0 text-white">
          <DialogTitle className="sr-only">Search the app</DialogTitle>
          <div className="flex items-center gap-2 border-b border-white/10 px-4">
            <Search className="h-4 w-4 shrink-0 text-white/40" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Where is…? e.g. invite a teammate, calling hours, logo"
              className="h-12 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/35" aria-label="Search" />
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {!q.trim() && (
              <div className="p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Try</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(EXAMPLES[portal || "admin"] || []).map((x) => <button key={x} onClick={() => setQ(x)} className="rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-white/75 hover:bg-white/10">{x}</button>)}
                </div>
                <button onClick={() => { setOpen(false); startTour({ mode: "full", resume: true }); }} className="mt-4 inline-flex items-center gap-1.5 text-xs text-[hsl(197,100%,62%)] hover:underline"><Sparkles className="h-3.5 w-3.5" /> Take the app tour</button>
              </div>
            )}
            {q.trim() && !hits.length && <p className="p-4 text-sm text-white/55">Nothing found for "{q}". Try another word, like "leads", "calendar" or "settings".</p>}
            {hits.map((h, n) => {
              const I = Icon(h);
              return (
                <div key={`${h.kind}${h.url}${h.title}`} onMouseEnter={() => setSel(n)}
                  className={`group flex items-start gap-3 rounded-lg px-3 py-2.5 ${n === sel ? "bg-white/[0.07]" : ""}`}>
                  <I className={`mt-0.5 h-4 w-4 shrink-0 ${h.kind === "answer" ? "text-[hsl(197,100%,62%)]" : "text-white/45"}`} />
                  <button type="button" onClick={() => go(h, false)} className="min-w-0 flex-1 text-left">
                    <p className="truncate text-sm font-medium text-white">{h.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-white/55">{h.detail}</p>
                    {h.chapter && <p className="mt-0.5 text-[10px] uppercase tracking-wider text-white/30">{h.chapter}</p>}
                  </button>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <button type="button" onClick={() => go(h, false)} className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-white/70 hover:bg-white/10">Take me there <ArrowRight className="h-3 w-3" /></button>
                    <button type="button" onClick={() => go(h, true)} className="rounded-md px-2 py-0.5 text-[11px] text-[hsl(197,100%,62%)] hover:bg-white/10">Show me</button>
                  </div>
                </div>
              );
            })}
          </div>
          {q.trim() && hits.length > 0 && <p className="border-t border-white/10 px-4 py-2 text-[10px] text-white/35">↑↓ to choose · Enter to open · Shift+Enter to show me</p>}
        </DialogContent>
      </Dialog>
    </>
  );
}
