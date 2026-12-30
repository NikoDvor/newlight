// The app tour overlay (Dec 28 2026, Niko). Walks the person's own sidebar, chapter by chapter and page by page,
// lighting up each part of the page with a short explanation. Starts by itself on a firm person's first sign-in,
// from Settings → Take the app tour, from ?tour=full (also ?tour=app / ?tour=admin), or from search → Show me.
// Rules: src/lib/guide/buildTour.ts (tested). Content: src/lib/guide/catalog.ts.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, List, X } from "lucide-react";
import { buildTour, chapters, pageTour } from "@/lib/guide/buildTour";
import { onTourCommand, startTour, useGuideNav, type TourCommand } from "@/lib/guide/store";
import { readProgress, saveProgress, shouldAutoStart } from "@/lib/guide/progress";
import { catalogFor } from "@/lib/guide/catalog";
import { scopedText } from "@/lib/firmAdminNav";
import { hasAdminBackup } from "@/lib/impersonation";
import type { Portal, TourStep } from "@/lib/guide/types";

type Rect = { top: number; left: number; width: number; height: number };

/** Finds what a step points at: "h1", a selector, or the start of a heading/tab/button's text. */
export function findTarget(find: string | undefined): HTMLElement | null {
  if (!find) return null;
  const main = (document.querySelector("main") || document.body) as HTMLElement;
  const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetParent !== null;
  if (find === "h1") {
    // The page's title: an h1, else the first big heading (some pages style a div as their title).
    const h = main.querySelector("h1");
    if (visible(h)) return h;
    const big = [...main.querySelectorAll<HTMLElement>("h2,[class*='text-2xl'],[class*='text-3xl']")].find((x) => visible(x) && (x.textContent || "").trim().length > 1);
    return big || null;
  }
  if (/^[#[.]/.test(find)) { const el = document.querySelector(find); return visible(el) ? el : null; }
  // Walk text nodes only (fast even on pages with thousands of rows) and keep the shortest match.
  const want = find.toLowerCase();
  let best: HTMLElement | null = null, bestLen = 1e9, seen = 0;
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n && seen < 6000; n = walker.nextNode()) {
    seen++;
    const raw = n.nodeValue;
    if (!raw || raw.length < want.length) continue;
    const t = raw.trim().toLowerCase();
    if (!t.startsWith(want) || t.length > want.length + 80 || t.length >= bestLen) continue;
    const el = n.parentElement;
    if (!el || el.offsetParent === null) continue;
    best = el; bestLen = t.length;
    if (t.length === want.length) break;
  }
  if (!best) return null;
  if (best.closest("button,[role=tab],a")) return best.closest("button,[role=tab],a") as HTMLElement;
  // Light up the card around a heading, when there is one close by.
  let cur: HTMLElement = best;
  const mw = main.clientWidth || window.innerWidth;
  for (let i = 0; i < 7 && cur.parentElement && cur.parentElement !== main; i++) {
    const p = cur.parentElement;
    const r = p.getBoundingClientRect();
    if (r.height > window.innerHeight * 0.8 || r.width > mw * 0.99) break;
    const cs = getComputedStyle(p);
    cur = p;
    if ((parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderTopLeftRadius) > 4) || p.tagName === "SECTION") return p;
  }
  return best;
}
/** Opens a tab by its name (only real tabs or tab-bar buttons — never an action button). */
function openTab(name: string) {
  const want = name.toLowerCase();
  const main = document.querySelector("main") || document.body;
  const tab = [...main.querySelectorAll<HTMLElement>("[role=tab]")].find((t) => (t.innerText || "").trim().toLowerCase() === want);
  if (tab) { tab.click(); return; }
  const btn = [...main.querySelectorAll<HTMLElement>("button")].find((b) => (b.innerText || "").trim().toLowerCase() === want && (b.parentElement?.querySelectorAll(":scope > button").length || 0) >= 3);
  btn?.click();
}

export function GuideTour({ portal, isStaff }: { portal: Portal; isStaff: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { nav, appName, portal: navPortal } = useGuideNav();
  const [mode, setMode] = useState<null | { kind: "full" } | { kind: "page"; path: string }>(null);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [menu, setMenu] = useState(false);
  const pendingResume = useRef<string | null>(null);
  const catalog = useMemo(() => catalogFor(portal), [portal]);
  const ready = navPortal === portal && nav.length > 0;

  const tour: TourStep[] = useMemo(() => {
    if (!mode || !ready) return [];
    return mode.kind === "full" ? buildTour(portal, nav, catalog, appName, scopedText) : pageTour(mode.path, nav, catalog, scopedText);
  }, [mode, ready, nav, catalog, appName, portal]);
  const step = tour[i];

  // Commands (Settings button, search → Show me)
  useEffect(() => onTourCommand(async (c: TourCommand) => {
    setMenu(false);
    if (c.mode === "page") { setMode({ kind: "page", path: c.path }); setI(Math.max(0, c.step || 0)); return; }
    const p = c.resume ? await readProgress(portal) : {};
    pendingResume.current = c.resume && p.at ? p.at : null;
    setMode({ kind: "full" }); setI(0);
    void saveProgress(portal, { seen_at: p.seen_at || new Date().toISOString() });
  }), [portal]);

  // ?tour=full (also the older ?tour=app / ?tour=admin links)
  useEffect(() => {
    const k = new URLSearchParams(location.search).get("tour");
    if (k === "full" || k === "app" || k === "admin") {
      setMode({ kind: "full" }); setI(0);
      const sp = new URLSearchParams(location.search); sp.delete("tour");
      navigate({ pathname: location.pathname, search: sp.toString() ? `?${sp}` : "" }, { replace: true });
    }
  }, [location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  // First sign-in: open by itself (a firm's own people only)
  useEffect(() => {
    if (portal !== "firm" || !ready) return;
    let off = false;
    readProgress(portal).then((p) => {
      if (off || !shouldAutoStart(p, { isStaff, impersonating: hasAdminBackup() })) return;
      setMode({ kind: "full" }); setI(0);
      void saveProgress(portal, { seen_at: new Date().toISOString() });
    }).catch(() => { /* offline: try next time */ });
    return () => { off = true; };
  }, [portal, ready, isStaff]);

  // Resume where they left off
  useEffect(() => {
    if (!tour.length || !pendingResume.current) return;
    const at = tour.findIndex((s) => s.key === pendingResume.current);
    pendingResume.current = null;
    if (at > 0) setI(at);
  }, [tour]);

  // Save the spot (full tour only)
  useEffect(() => {
    if (mode?.kind !== "full" || !step) return;
    const t = setTimeout(() => void saveProgress(portal, step.kind === "finish" ? { at: undefined, done_at: new Date().toISOString() } : { at: step.key }), 600);
    return () => clearTimeout(t);
  }, [mode, step?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Go to the step's page
  useEffect(() => {
    if (!step) return;
    if (location.pathname !== step.route) navigate(step.route);
  }, [step?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Find and follow the highlighted spot (pages load data first, so keep looking for a few seconds)
  useLayoutEffect(() => {
    setRect(null);
    if (!step || location.pathname !== step.route) return;
    let cancelled = false, tries = 0, el: HTMLElement | null = null, tabbed = false, rescrolls = 0;
    // Pages keep loading after the spot is found (things above it grow), so bring it back into view when it moves off.
    const measure = (fix = false) => {
      if (cancelled || !el) return;
      let r = el.getBoundingClientRect();
      if (fix && rescrolls < 4 && (r.top < 64 || r.bottom > window.innerHeight - 24)) { rescrolls++; el.scrollIntoView({ block: "center" }); r = el.getBoundingClientRect(); }
      if (r.width && r.height) setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const look = () => {
      if (cancelled) return;
      if (step.tab && !tabbed && tries > 2) { openTab(step.tab); tabbed = true; }
      el = findTarget(step.find);
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        [300, 700, 1300, 2200, 3200, 4500].forEach((ms) => setTimeout(() => measure(true), ms));
      } else if (tries++ < 40) setTimeout(look, 200); // slow pages: keep looking for ~8 seconds
    };
    look();
    const onMove = () => measure(false);
    window.addEventListener("resize", onMove);
    const main = document.querySelector("main");
    main?.addEventListener("scroll", onMove, { passive: true });
    window.addEventListener("scroll", onMove, { passive: true });
    return () => { cancelled = true; window.removeEventListener("resize", onMove); main?.removeEventListener("scroll", onMove); window.removeEventListener("scroll", onMove); };
  }, [step?.key, location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: ← → and Esc
  useEffect(() => {
    if (!step) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") end();
      else if (e.key === "ArrowRight") setI((x) => Math.min(tour.length - 1, x + 1));
      else if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (!step) return null;
  function end() { setMode(null); setI(0); setMenu(false); }
  const last = i === tour.length - 1;
  const nextPage = tour.findIndex((s, k) => k > i && s.kind === "page");
  const pad = 8;
  const vh = window.innerHeight, vw = window.innerWidth;
  const cardW = Math.min(380, vw - 24);
  let cardStyle: React.CSSProperties = { left: (vw - cardW) / 2, top: Math.max(16, vh / 2 - 130), width: cardW };
  if (rect) {
    const below = rect.top + rect.height + pad + 14;
    const top = below + 230 < vh ? below : Math.max(12, rect.top - pad - 14 - 230);
    cardStyle = { width: cardW, top: Math.min(top, vh - 250), left: Math.max(12, Math.min(vw - cardW - 12, rect.left + rect.width / 2 - cardW / 2)) };
  }
  const chs = mode?.kind === "full" ? chapters(tour) : [];
  const label = step.kind === "welcome" ? "App tour" : step.kind === "finish" ? "Done" : mode?.kind === "full" ? `${step.chapter} · page ${step.pageNo} of ${step.pages}` : step.page;

  return createPortal(
    <div className="fixed inset-0 z-[250]" aria-live="polite" role="dialog" aria-label="App tour">
      <style>{`@keyframes nlBreathe{0%,100%{opacity:.25}50%{opacity:1}}.nl-tour-breathe{animation:nlBreathe 5.5s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.nl-tour-breathe{animation:none}}`}</style>
      <div className="absolute inset-0 bg-[hsla(222,50%,3%,.62)]" onClick={() => setMenu(false)} />
      <AnimatePresence>
        {rect && (
          <motion.div key={step.key} className="pointer-events-none absolute rounded-xl"
            initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2,
              boxShadow: "0 0 0 2px hsl(197,100%,60%), 0 0 24px 2px hsla(197,100%,55%,.55), 0 0 0 9999px hsla(222,50%,3%,.25)" }}>
            <span className="absolute inset-x-6 -top-px h-px nl-tour-breathe" style={{ background: "linear-gradient(90deg, transparent, white, transparent)" }} />
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div key={"c" + step.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        className="absolute rounded-2xl border border-[hsla(197,100%,55%,.45)] bg-[hsl(222,42%,8%)] p-4 shadow-[0_20px_60px_-20px_hsla(197,100%,50%,.6)]" style={cardStyle}>
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-[hsl(197,100%,62%)]">{label}</span>
          <div className="flex shrink-0 items-center gap-1">
            {chs.length > 1 && <button type="button" onClick={() => setMenu((m) => !m)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-white/60 hover:bg-white/10 hover:text-white" aria-label="Chapters"><List className="h-3.5 w-3.5" /> Chapters</button>}
            <button type="button" onClick={end} aria-label="Close the tour" className="rounded-md p-0.5 text-white/50 hover:bg-white/10"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="mt-2 text-[16px] font-semibold text-white">{step.title}</div>
        <p className="mt-1 max-h-[38vh] overflow-y-auto text-[13.5px] leading-relaxed text-white/75">{step.body}</p>
        <div className="mt-3 h-[3px] w-full overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[hsl(197,100%,58%)] transition-all" style={{ width: `${((i + 1) / tour.length) * 100}%` }} /></div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="inline-flex items-center gap-1 text-[12px] text-white/60 disabled:opacity-30"><ArrowLeft className="h-3.5 w-3.5" />Back</button>
          <div className="flex items-center gap-2">
            {mode?.kind === "full" && nextPage > i + 1 && <button type="button" onClick={() => setI(nextPage)} className="text-[12px] text-white/50 hover:text-white">Skip page</button>}
            <button type="button" onClick={() => (last ? end() : setI(i + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-[hsl(197,100%,50%)] px-3 py-1.5 text-[12px] font-semibold text-[hsl(222,50%,6%)]">
              {last ? "Finish" : step.kind === "welcome" ? "Start" : "Next"}{!last && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        {menu && (
          <div className="mt-3 max-h-[40vh] space-y-2 overflow-y-auto border-t border-white/10 pt-3">
            {chs.map((c) => (
              <div key={c.chapter}>
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">{c.chapter}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {c.pages.map((p) => (
                    <button key={p.at} type="button" onClick={() => { setI(p.at); setMenu(false); }}
                      className={`rounded-md px-2 py-1 text-[11px] ${tour[i].pageNo === tour[p.at].pageNo ? "bg-[hsl(197,100%,50%)] text-[hsl(222,50%,6%)]" : "bg-white/[0.06] text-white/75 hover:bg-white/10"}`}>{p.page}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}

/** "Take the app tour" (Settings, AI Insights). Offers to continue when they stopped partway. */
export function TourButton({ portal, className = "" }: { portal: Portal; className?: string }) {
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => { readProgress(portal).then((p) => setAt(p.at && !p.done_at ? p.at : null)).catch(() => {}); }, [portal]);
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button type="button" onClick={() => startTour({ mode: "full" })} className="relative z-10 inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20" style={{ color: "#fff" }}>Take the app tour</button>
      {at && <button type="button" onClick={() => startTour({ mode: "full", resume: true })} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10">Continue where you left off</button>}
    </div>
  );
}

