import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, ArrowLeftRight, LogOut, Zap, Building2, ChevronDown, UserCircle, Pencil } from "lucide-react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FirmSidebar } from "./FirmSidebar";
import { FirmBell, FirmSearch } from "./FirmHeaderTools";
import { supabase } from "@/integrations/supabase/client";
import NeuralBackground from "@/components/fx/NeuralBackground";
import { DbDownBanner } from "@/components/DbDownBanner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import { firmWords } from "@/lib/firmWorkspace";

// New sub-account ("firm workspace", Dec 14 2026). Admin account first; employee accounts come later.
export interface Firm { id: string; business_name: string; firm_type: string | null; service_package: string | null; active_steps: number[] | null }
export interface FirmCtx { firm: Firm; steps: number[]; words: ReturnType<typeof firmWords> }
const Ctx = createContext<FirmCtx | null>(null);
/** Lets the salesman portal (/rep) give firm pages the same context. */
export const FirmCtxProvider = Ctx.Provider;
export const useFirm = () => { const c = useContext(Ctx); if (!c) throw new Error("useFirm outside FirmLayout"); return c; };

const LAST = "nl-firm-last";
const BG = "transparent"; // the 3D NeuralBackground shows through (same as the NewLight admin)

export default function FirmLayout() {
  const { user, isSessionLoading, isAdmin, activeClientId, setActiveClientId, signOut } = useWorkspace();
  const [firm, setFirm] = useState<Firm | null>(null);
  const [firms, setFirms] = useState<Firm[] | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!user) return;
    (supabase as any).from("clients").select("id, business_name, firm_type, service_package, active_steps")
      .not("firm_type", "is", null).order("business_name")
      .then(({ data }: any) => {
        const list = (data || []) as Firm[];
        setFirms(list);
        // Reopen the last firm after a reload (admin), unless they chose "All firms".
        let last: string | null = null; try { last = sessionStorage.getItem(LAST); } catch { /* storage off */ }
        const pick = list.find((f) => f.id === activeClientId) || (last ? list.find((f) => f.id === last) : undefined) || (!isAdmin && list.length === 1 ? list[0] : undefined) || null;
        if (pick && pick.id !== activeClientId) setActiveClientId(pick.id);
        setFirm(pick);
      });
  }, [user, activeClientId, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { if (firm) sessionStorage.setItem(LAST, firm.id); } catch { /* storage off */ } }, [firm]);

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
              <div className="mb-3 flex items-center gap-2"><div className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: "linear-gradient(135deg, hsl(211 96% 56%), hsl(197 92% 68%))", boxShadow: "0 0 14px -2px hsla(211,96%,60%,.4)" }}><Zap className="h-4 w-4 text-white" /></div><span className="text-sm font-bold text-white/85">NewLight</span></div>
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
  const typeLabel = FIRM_TYPES.find((t) => t.k === firm.firm_type)?.l || "Firm";
  const PKG: Record<string, string> = { growth: "Growth", command_center: "Command Center", enterprise: "Enterprise" };
  const switchTo = (id: string) => { setActiveClientId(id); navigate("/firm"); };

  return (
    <Ctx.Provider value={{ firm, steps, words }}>
      <SidebarProvider>
        <NeuralBackground />
        <div className="nl-shell firm-shell relative z-[1] min-h-screen flex w-full" style={{ background: BG }}>
          <FirmSidebar firm={firm} steps={steps} words={words} />
          <div className="flex-1 flex flex-col min-w-0">
            <header className="sticky top-0 z-20 h-14 flex items-center justify-between px-3 sm:px-6 shrink-0 border-b" style={{
              background: "hsla(218,42%,8%,.97)", backdropFilter: "blur(28px) saturate(1.6)",
              borderColor: "hsla(211,96%,60%,.12)", boxShadow: "0 1px 0 0 hsla(211,96%,60%,.06), 0 4px 20px -4px hsla(0,0%,0%,.3)",
            }}>
              <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
                <SidebarTrigger className="shrink-0 h-9 w-9 text-white/60 hover:text-white transition-colors" />
                <span className="min-w-0 truncate text-xs font-semibold text-white/80 sm:hidden">{firm.business_name.replace(/ \(Demo\)$/, "")}</span>
                <div className="hidden sm:flex items-center gap-2 shrink-0">
                  <div className="h-6 w-6 rounded-md flex items-center justify-center" style={{ background: "linear-gradient(135deg, hsl(211 96% 56%), hsl(197 92% 68%))", boxShadow: "0 0 14px -2px hsla(211,96%,60%,.4)" }}>
                    <Zap className="h-3 w-3 text-white" />
                  </div>
                  <span className="text-xs font-bold tracking-tight text-white/80">{typeLabel} Admin</span>
                  <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">{PKG[firm.service_package || ""] || "Firm"}</span>
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
                <FirmSearch firm={firm} steps={steps} words={words} />
                {isAdmin && (firms?.length || 0) > 1 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="flex max-w-[220px] items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white/80 hover:bg-white/[0.08]">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-[hsl(197,92%,68%)]" />
                        <span className="hidden truncate sm:inline">{firm.business_name}</span>
                        <ChevronDown className="h-3 w-3 shrink-0 text-white/40" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-[min(24rem,calc(100vw-1rem))] max-h-[70vh] overflow-y-auto">
                      {FIRM_TYPES.map((t) => {
                        const list = (firms || []).filter((f) => f.firm_type === t.k);
                        if (!list.length) return null;
                        return (
                          <div key={t.k}>
                            <DropdownMenuLabel className="text-[10px] uppercase tracking-wider opacity-60">{t.l}</DropdownMenuLabel>
                            {list.map((f) => (
                              <DropdownMenuItem key={f.id} onClick={() => switchTo(f.id)} className={f.id === firm.id ? "font-semibold" : ""}>
                                <span className="truncate flex-1">{f.business_name}</span>
                                <span className="ml-2 text-[10px] opacity-60">{PKG[f.service_package || ""] || ""}</span>
                              </DropdownMenuItem>
                            ))}
                          </div>
                        );
                      })}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => { try { sessionStorage.removeItem(LAST); } catch { /* storage off */ } setActiveClientId(null); setFirm(null); }}><ArrowLeftRight className="h-4 w-4 mr-2" /> All firms</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <FirmBell firm={firm} steps={steps} />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" title="Account" aria-label="Account menu" className="h-8 w-8 rounded-full flex items-center justify-center transition-transform hover:scale-105" style={{ background: "linear-gradient(135deg, hsl(197 92% 68%), hsl(217 90% 58%))", boxShadow: "0 2px 16px -3px hsla(211,96%,56%,.4)" }}>
                      <span className="text-xs font-bold text-white">{firm.business_name.slice(0, 2).toUpperCase()}</span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => navigate("/firm/settings")}><Building2 className="h-4 w-4 mr-2" /> Firm settings</DropdownMenuItem>
                    {isAdmin && <DropdownMenuItem onClick={() => navigate(`/admin/firm-activation/${firm.id}`)}><Pencil className="h-4 w-4 mr-2" /> Edit activation</DropdownMenuItem>}
                    {isAdmin && <DropdownMenuItem onClick={() => navigate("/admin")}><LayoutDashboard className="h-4 w-4 mr-2" /> NewLight admin</DropdownMenuItem>}
                    <DropdownMenuItem onClick={() => navigate("/account-security")}><UserCircle className="h-4 w-4 mr-2" /> My account</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={async () => { await signOut(); navigate("/auth"); }} className="text-red-500 focus:text-red-500"><LogOut className="h-4 w-4 mr-2" /> Sign out</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>
            <DbDownBanner />
            <main className="flex-1 min-w-0 overflow-auto relative flex flex-col">
              <div key={firm.id + location.pathname} className="animate-fade-in w-full min-w-0 p-4 sm:p-6 lg:p-10 relative z-1 flex-1">
                <Outlet />
              </div>
            </main>
          </div>
        </div>
      </SidebarProvider>
    </Ctx.Provider>
  );
}
