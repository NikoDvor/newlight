import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, ArrowLeft, ArrowRight } from "lucide-react";
import { setDemoPkg } from "@/lib/demoPackage";
import type { PackageKey } from "@/lib/packages";

/**
 * Live app tour — walks a salesman through the REAL screens, one frame at a time.
 * Start it by opening any employee page with ?tour=app (Training → Module 2 has the button).
 * Each step: go to a route, find an element (data-tour="…" or a nav link), light it up with glowing
 * lines, and explain it. If the element isn't on screen (e.g. the phone menu is closed), the step
 * shows as a centered card instead — the tour never gets stuck.
 */

/** Dec 18 2026: three tours share this engine: ?tour=app (salesman), ?tour=admin (NewLight admin), ?tour=demo (the
 *  salesman's Demo of a firm account; steps can switch the demo package to show the locks). */
interface Step { route: string; target?: string; title: string; body: string; pkg?: PackageKey }

export const APP_TOUR: Step[] = [
  { route: "/employee/generic", title: "Welcome to your app", body: "This is your Dashboard — home. Everything you need today starts here. Tap Next to walk through every screen." },
  { route: "/employee/generic", target: '[data-tour="why"]', title: "Your goal, every day", body: "Your countdown and today's quote from Training Module 9. Only you can see them." },
  { route: "/employee/generic", target: '[data-tour="today"]', title: "Today strip", body: "Meetings today, outcomes overdue, Form 1s and Onboarding Preps (2) this week, Pay & Signs waiting, wins this month. Tap any tile." },
  { route: "/employee/generic", target: '[data-tour="board"]', title: "Your board", body: "Every lead by stage: Cold → Warm → Hot → Won. Red flags tell you what needs you. Tap a lead to open its profile." },
  { route: "/employee/generic", target: '[data-tour="forms"]', title: "Your Forms", body: "Discovery Meeting (1) is your booking link. Onboarding Prep (2) is Onboarding Prep. Pay & Sign (3) is Pay & Sign. Only forms move a lead up." },
  { route: "/employee/lead-sourcing", target: '[data-tour="pull"]', title: "Pull leads", body: "Pick a territory, a firm type and how many. They land in your Dialer and My Leads right away." },
  { route: "/employee/dialer", title: "The Dialer", body: "Each row is a firm. Tap a row for every decision maker with their own numbers. Calls you make here count in your daily total. Pick an outcome after every call, then Mark Dialed." },
  { route: "/employee/leads", title: "My Leads", body: "Every lead you own. Buttons on each lead: Numbers (Discovery), + Meeting, Booked elsewhere, Onboarding Prep." },
  { route: "/employee/calendar", title: "My Calendar", body: "Your meetings. Open one to switch it to 'away from our Zoom', add attendees, or log the outcome." },
  { route: "/employee/my-stats", title: "My Stats", body: "Dials, meetings, close rates and meeting effort — next to the team average." },
  { route: "/employee/recordings", title: "My Recordings", body: "Every meeting on our Zoom saves here by itself — video, audio and transcript. Upload anything else." },
  { route: "/employee/training", title: "You're done", body: "That's the whole app. Back to training — and come back to this tour anytime from Module 2." },
];

export const ADMIN_TOUR: Step[] = [
  { route: "/admin", title: "Welcome to the Command Center", body: "This is AI Insights, your home. Every number here is live. Tap Next to walk through the whole app." },
  { route: "/admin", target: "#dash-contribution", title: "What we brought our clients", body: "Visitors, leads, meetings, clients and confirmed revenue that came from NewLight's work, for every client, and whether each client's tracking is set up." },
  { route: "/admin", target: "#dash-meetings", title: "Meetings & tasks", body: "Every sales meeting and task for any period, with the calendar to jump to any date." },
  { route: "/admin/growth-advisor", title: "AI Growth Advisor", body: "The service side. Today shows what needs attention, your meetings, your to-do list (NewLight's AI items in purple, manual in yellow, repeating in blue, urgent in red) and every client's work." },
  { route: "/admin/growth-advisor/reports", title: "Client reports", body: "Each week the app drafts every client's report. Download it, edit it, upload the final file, present it in the meeting and send it from here." },
  { route: "/admin/growth-advisor/compliance", title: "Compliance & approvals", body: "What needs approving comes first: the Content Vault. Nothing goes public without the check, the firm's approval and our final approval." },
  { route: "/admin/statistics/close-rates", title: "Close rates", body: "Conversion at every stage, Cold → Warm → Hot → Won, for the company, a team or one salesman, by channel, call outcome and meeting number." },
  { route: "/admin/statistics/cold", title: "Cold outreach", body: "Dialer, Text and LinkedIn, each with its own numbers and templates." },
  { route: "/admin/lead-organization", title: "Lead Organization", body: "Every lead, meeting and follow-up by salesman, plus reassigning, territories and imports." },
  { route: "/admin/won-clients", title: "Clients", body: "Every client's file. The Health tab shows each client's services, flags, deliverables, firm access, tools and billing." },
  { route: "/admin/legal-vault", title: "Legal Vault", body: "Every document a client signed. NewLight's own papers are in Company Records." },
  { route: "/admin", title: "You're done", body: "That's the Command Center. Start this tour again any time from the button on AI Insights." },
];

export const DEMO_TOUR: Step[] = [
  { route: "/firm", pkg: "enterprise", title: "Your firm's own Command Center", body: "This is what the firm gets with Enterprise: their own app, branded, with sample clients. Let's walk through it." },
  { route: "/firm", target: "#dash-contribution", title: "What NewLight brings them", body: "Every visitor, lead, meeting and client that came from our work, and their share of everything. Proof, not promises." },
  { route: "/firm/growth", title: "AI Growth Advisor", body: "Step 1 and 2: getting found and filling the calendar. Their services, the work in progress, what's waiting on them and their results." },
  { route: "/firm/statistics", title: "Statistics", body: "Every number for any day, week, month, quarter or year: close rates at every stage, by advisor." },
  { route: "/firm/sales-pipeline", title: "Their pipeline", body: "Step 3: winning the client. Every prospect from booked meeting to won client, with every outcome logged." },
  { route: "/firm/meeting-vault", title: "Meeting Vault", body: "Every meeting ever, with recordings and outcomes. Nothing gets lost." },
  { route: "/firm/compliance/approvals", title: "Compliance built in", body: "Every post, page and ad is checked and approved before it goes out." },
  { route: "/firm/growth", pkg: "command_center", title: "Command Center package", body: "With Command Center only, the growth services lock: still visible, with a lock. That's what they'd add with Growth or Enterprise." },
  { route: "/firm/sales-pipeline", pkg: "growth", title: "Growth package", body: "With Growth only, the sales pipeline locks instead. Enterprise unlocks everything." },
  { route: "/firm", pkg: "enterprise", title: "Back to Enterprise", body: "Everything unlocked. Pick a package any time from the bar at the top of the demo." },
];
// Dec 28 2026: ?tour=app / ?tour=admin now open the full guide tour (src/components/guide/GuideTour.tsx); this engine
// only runs the salesman's Demo tour (package switching).
const TOURS: Record<string, Step[]> = { demo: DEMO_TOUR };

type Rect = { top: number; left: number; width: number; height: number };

export function AppTour() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const [active, setActive] = useState(false);
  const [tourKey, setTourKey] = useState("app");
  const TOUR = TOURS[tourKey] || APP_TOUR;
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  // Start from ?tour=app | admin | demo
  useEffect(() => {
    const k = params.get("tour");
    if (k && TOURS[k] && !active) {
      setTourKey(k); setActive(true); setI(0);
      if (TOURS[k][0].pkg) setDemoPkg(TOURS[k][0].pkg!);
      navigate(TOURS[k][0].route, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  const step = TOUR[i];

  // Go to the step's route (and, on the Demo tour, show the step's package)
  useEffect(() => {
    if (!active || !step) return;
    if (step.pkg) setDemoPkg(step.pkg);
    if (location.pathname !== step.route) navigate(step.route);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, i]);

  // Find the target (poll — pages load data first)
  useLayoutEffect(() => {
    if (!active || !step) return;
    setRect(null);
    if (!step.target || location.pathname !== step.route) return;
    let tries = 0, cancelled = false;
    const find = () => {
      if (cancelled) return;
      const el = document.querySelector(step.target!) as HTMLElement | null;
      if (el && el.offsetParent !== null) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        // Pages keep loading after the target appears (things above it grow), so measure again for a few seconds.
        [350, 800, 1400, 2200, 3200].forEach((ms) => setTimeout(() => {
          if (cancelled) return;
          const r = el.getBoundingClientRect();
          setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
        }, ms));
      } else if (tries++ < 20) setTimeout(find, 200);
    };
    find();
    const onMove = () => {
      const el = step.target ? document.querySelector(step.target) as HTMLElement | null : null;
      if (el) { const r = el.getBoundingClientRect(); setRect({ top: r.top, left: r.left, width: r.width, height: r.height }); }
    };
    window.addEventListener("resize", onMove);
    document.querySelector("main")?.addEventListener("scroll", onMove, { passive: true });
    return () => { cancelled = true; window.removeEventListener("resize", onMove); document.querySelector("main")?.removeEventListener("scroll", onMove); };
  }, [active, i, location.pathname]);

  if (!active || !step) return null;
  const end = () => { setActive(false); setI(0); };
  const last = i === TOUR.length - 1;
  const pad = 8;

  // Place the card below the target if there's room, else above; centered when no target.
  const vh = window.innerHeight, vw = window.innerWidth;
  const cardW = Math.min(360, vw - 32);
  let cardStyle: React.CSSProperties = { left: (vw - cardW) / 2, top: vh / 2 - 110, width: cardW };
  if (rect) {
    const below = rect.top + rect.height + pad + 16;
    const top = below + 200 < vh ? below : Math.max(16, rect.top - pad - 16 - 200);
    cardStyle = { width: cardW, top, left: Math.max(16, Math.min(vw - cardW - 16, rect.left + rect.width / 2 - cardW / 2)) };
  }

  return createPortal(
    <div className="fixed inset-0 z-[100]" aria-live="polite">
      <style>{`@keyframes nlBreathe{0%,100%{opacity:.25}50%{opacity:1}}.nl-academy-breathe{animation:nlBreathe 5.5s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.nl-academy-breathe{animation:none}}`}</style>
      {/* dim everything; the highlighted frame is drawn on top */}
      <div className="absolute inset-0 bg-[hsla(222,50%,3%,.72)]" onClick={end} />
      <AnimatePresence>
        {rect && (
          <motion.div key={i} className="pointer-events-none absolute rounded-xl"
            initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2,
              boxShadow: "0 0 0 2px hsl(197,100%,60%), 0 0 24px 2px hsla(197,100%,55%,.55), 0 0 0 9999px hsla(222,50%,3%,.15)" }}>
            <span className="absolute inset-x-6 -top-px h-px nl-academy-breathe" style={{ background: "linear-gradient(90deg, transparent, white, transparent)" }} />
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div key={"c" + i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        className="absolute rounded-2xl border border-[hsla(197,100%,55%,.45)] bg-[hsl(222,42%,8%)] p-4 shadow-[0_20px_60px_-20px_hsla(197,100%,50%,.6)]" style={cardStyle}>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[hsl(197,100%,62%)]">Tour · {i + 1} / {TOUR.length}</span>
          <button type="button" onClick={end} aria-label="End tour"><X className="h-4 w-4 text-white/50" /></button>
        </div>
        <div className="mt-2 text-[16px] font-semibold text-white">{step.title}</div>
        <p className="mt-1 text-[13.5px] leading-relaxed text-white/75">{step.body}</p>
        <div className="mt-3 flex gap-1">
          {TOUR.map((_, k) => <span key={k} className="h-[3px] flex-1 rounded-full" style={{ background: k <= i ? "hsl(197,100%,58%)" : "hsla(0,0%,100%,.12)" }} />)}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="inline-flex items-center gap-1 text-[12px] text-white/60 disabled:opacity-30"><ArrowLeft className="h-3.5 w-3.5" />Back</button>
          <button type="button" onClick={() => (last ? end() : setI(i + 1))}
            className="inline-flex items-center gap-1 rounded-lg bg-[hsl(197,100%,50%)] px-3 py-1.5 text-[12px] font-semibold text-[hsl(222,50%,6%)]">
            {last ? "Finish" : "Next"}{!last && <ArrowRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}

export default AppTour;
