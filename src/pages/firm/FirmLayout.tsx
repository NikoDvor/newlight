import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Navigate, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, Users, KanbanSquare, BellRing, Vault, ShieldCheck, FileStack, Upload, Megaphone, ScrollText, ArrowLeftRight, LogOut, ClipboardList, Radar, CalendarCheck2, Trophy, BarChart3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import NeuralBackground from "@/components/fx/NeuralBackground";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import { firmWords } from "@/lib/firmWorkspace";
import newlightLogo from "@/assets/newlight-logo.jpg";

// New sub-account ("firm workspace", Dec 14 2026). Admin account first; employee accounts come later.
export interface Firm { id: string; business_name: string; firm_type: string | null; service_package: string | null; active_steps: number[] | null }
interface FirmCtx { firm: Firm; steps: number[]; words: ReturnType<typeof firmWords> }
const Ctx = createContext<FirmCtx | null>(null);
export const useFirm = () => { const c = useContext(Ctx); if (!c) throw new Error("useFirm outside FirmLayout"); return c; };

const BG = "transparent"; // the 3D NeuralBackground shows through (same as the NewLight admin)

export default function FirmLayout() {
  const { user, isSessionLoading, isAdmin, activeClientId, setActiveClientId, signOut } = useWorkspace();
  const [firm, setFirm] = useState<Firm | null>(null);
  const [firms, setFirms] = useState<Firm[] | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    (supabase as any).from("clients").select("id, business_name, firm_type, service_package, active_steps")
      .not("firm_type", "is", null).order("business_name")
      .then(({ data }: any) => {
        const list = (data || []) as Firm[];
        setFirms(list);
        setFirm(list.find((f) => f.id === activeClientId) || (!isAdmin && list.length === 1 ? list[0] : null));
      });
  }, [user, activeClientId, isAdmin]);

  const steps = useMemo(() => {
    const s = firm?.active_steps || [];
    return s.length ? s : [1, 2, 3];
  }, [firm]);

  if (isSessionLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;

  if (!firm) {
    const PK: Record<string, string> = { growth: "Growth", command_center: "Command Center", enterprise: "Enterprise" };
    const groups = FIRM_TYPES.map((t) => ({ t, list: (firms || []).filter((f) => f.firm_type === t.k) })).filter((g) => g.list.length);
    return (
      <><NeuralBackground /><div className="nl-shell relative z-[1] min-h-screen p-6 md:p-10" style={{ background: BG }}>
        <div className="mx-auto max-w-5xl">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <img src={newlightLogo} alt="NewLight" className="h-9 w-auto mb-3 object-contain" />
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[hsl(197,92%,68%)]/80">Firm workspaces</p>
              <h1 className="text-2xl font-bold text-white">Open a firm</h1>
              <p className="text-sm text-white/50 mt-1">Every firm activated on Form 4, by firm type and package.</p>
            </div>
            {isAdmin && <div className="flex gap-2">
              <button onClick={() => navigate("/admin/firm-activation")} className="rounded-lg px-3 py-2 text-xs font-semibold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>+ Activate a firm</button>
              <button onClick={() => navigate("/admin")} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70" style={{ background: "hsla(218,42%,10%,.7)" }}>NewLight admin</button>
            </div>}
          </div>
          {firms === null && <p className="text-sm text-white/40">Loading…</p>}
          {firms?.length === 0 && <p className="text-sm text-white/40">No firms yet. Activate one on Form 4 with a firm type.</p>}
          <div className="space-y-6">
            {groups.map(({ t, list }) => (
              <div key={t.k}>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/55">{t.l} <span className="text-white/30">· {list.length}</span></p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((f) => (
                    <button key={f.id} onClick={() => setActiveClientId(f.id)} className="group text-left rounded-2xl border border-white/10 p-4 transition-all hover:border-[hsl(211,96%,60%)]/50 hover:-translate-y-0.5"
                      style={{ background: "hsla(218,42%,10%,.72)", backdropFilter: "blur(18px)" }}>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-sm font-bold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))", boxShadow: "0 0 18px -4px hsla(211,96%,60%,.6)" }}>{f.business_name.slice(0, 1)}</div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{f.business_name}</p>
                          <p className="text-[11px] text-white/45">{t.l}</p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">{PK[f.service_package || ""] || f.service_package}</span>
                        {(f.active_steps || []).map((n) => <span key={n} className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-white/55">Step {n}</span>)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div></>
    );
  }

  const words = firmWords(firm.firm_type);
  const has3 = steps.includes(3);
  const hasGrowth = steps.includes(1) || steps.includes(2);
  const sections: { label: string; items: { to: string; label: string; icon: any }[] }[] = [
    { label: "Firm", items: [{ to: "/firm", label: "AI Insights", icon: LayoutDashboard }, ...(has3 ? [{ to: "/firm/statistics", label: "Statistics", icon: BarChart3 }] : [])] },
    ...(has3 ? [{ label: "Clients", items: [
      { to: "/firm/clients", label: words.clients, icon: Users },
      { to: "/firm/pipeline", label: "Pipeline", icon: KanbanSquare },
      ...(firm.firm_type === "insurance" || firm.firm_type === "hybrid" ? [{ to: "/firm/policies", label: "Policies", icon: ScrollText }] : []),
      { to: "/firm/monitoring", label: "Monitoring", icon: BellRing },
      { to: "/firm/vault", label: "Client Vault", icon: Vault },
    ] }] : []),
    ...(has3 ? [{ label: "Sales", items: [
      // Firm admin = oversight. Lead Finder and Dialer are salesman tools (their own accounts, coming next).
      { to: "/firm/lead-organization", label: "Lead Organization", icon: Radar },
      { to: "/firm/meetings", label: "Meetings", icon: CalendarCheck2 },
      { to: "/firm/scoreboard", label: "Scoreboard", icon: Trophy },
    ] }] : []),
    ...(hasGrowth ? [{ label: "Marketing", items: [{ to: "/firm/marketing", label: "Growth channels", icon: Megaphone }] }] : []),
    { label: "Setup", items: [
      { to: "/firm/compliance", label: "Compliance Center", icon: ShieldCheck },
      ...(has3 ? [{ to: "/firm/forms", label: "Forms", icon: ClipboardList }, { to: "/firm/templates", label: "Templates", icon: FileStack }, { to: "/firm/import", label: "Bring your CRM", icon: Upload }] : []),
    ] },
  ];
  const typeLabel = FIRM_TYPES.find((t) => t.k === firm.firm_type)?.l || "Firm";

  return (
    <Ctx.Provider value={{ firm, steps, words }}>
      <NeuralBackground />
      <div className="nl-shell relative z-[1] min-h-screen flex flex-col md:flex-row" style={{ background: BG }}>
        <aside className="md:w-60 md:sticky md:top-0 md:h-screen md:overflow-y-auto shrink-0 border-b md:border-b-0 md:border-r border-white/10" style={{ background: "hsla(218,42%,8%,.88)", backdropFilter: "blur(24px) saturate(1.5)" }}>
          <div className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl flex items-center justify-center text-sm font-bold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>
              {firm.business_name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{firm.business_name}</p>
              <p className="text-[10px] uppercase tracking-wider text-white/45">{typeLabel}</p>
            </div>
          </div>
          <nav className="flex md:block gap-1 overflow-x-auto px-2 pb-2 md:pb-4">
            {sections.map((s) => (
              <div key={s.label} className="flex md:block gap-1 md:mb-3">
                <p className="hidden md:block px-3 pb-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/70">{s.label}</p>
                {s.items.map((i) => (
                  <NavLink key={i.to} to={i.to} end={i.to === "/firm"}
                    className={({ isActive }) => `flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] transition-colors ${isActive ? "bg-[hsla(211,96%,60%,.16)] text-white" : "text-white/60 hover:text-white hover:bg-white/[0.05]"}`}>
                    <i.icon className="h-4 w-4 shrink-0" /> {i.label}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <div className="hidden md:block px-2 pb-4 space-y-1">
            {isAdmin && (
              <button onClick={() => { setActiveClientId(null); setFirm(null); }} className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12px] text-white/50 hover:text-white hover:bg-white/[0.05]">
                <ArrowLeftRight className="h-4 w-4" /> Switch firm
              </button>
            )}
            {isAdmin && (
              <button onClick={() => navigate("/admin")} className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12px] text-white/50 hover:text-white hover:bg-white/[0.05]">
                <LayoutDashboard className="h-4 w-4" /> NewLight admin
              </button>
            )}
            <button onClick={async () => { await signOut(); navigate("/auth"); }} className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12px] text-white/50 hover:text-white hover:bg-white/[0.05]">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </aside>
        <main className="flex-1 min-w-0 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </Ctx.Provider>
  );
}
