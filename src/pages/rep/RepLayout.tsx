import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  BarChart3, Globe, Target, ClipboardList, Search, Phone, BookOpen, ShieldCheck, CalendarDays, GraduationCap, UserCircle, LogOut, Zap,
  ChevronDown, ChevronLeft, Eye, Bell, Users,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarHeader, SidebarFooter,
  SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import NeuralBackground from "@/components/fx/NeuralBackground";
import { DbDownBanner } from "@/components/DbDownBanner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { FirmCtxProvider } from "@/pages/firm/FirmLayout";
import { db } from "@/pages/firm/firmUi";
import { firmWords } from "@/lib/firmWorkspace";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import { RepCtx, type RepSeat } from "./repContext";
import { useNavGroups } from "@/hooks/useNavGroups";

/**
 * Firm salesman portal (Dec 15 2026): the NewLight salesman account, tailored to a financial firm.
 * A salesman sees only their own leads, calls, meetings and the firm's playbook. NewLight admins can preview any
 * salesman read-only (/rep?preview=<firm id>&as=<user id>, opened from the firm's Salesmen page).
 */
interface NavItem { title: string; description: string; url: string; icon: any }
const TOP: NavItem[] = [
  { title: "My Pipeline", description: "Your day: callbacks, meetings, pace.", url: "/rep", icon: BarChart3 },
  { title: "Lead Organization", description: "Your rules, your list, claim leads.", url: "/rep/lead-organization", icon: Globe },
  { title: "My Stats", description: "Dials to wins, best hours, objections.", url: "/rep/stats", icon: Target },
];
const GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "Leads", items: [
    { title: "My Leads", description: "Your list by status.", url: "/rep/leads", icon: ClipboardList },
    { title: "Lead Sourcing", description: "Pull new leads into your list.", url: "/rep/lead-sourcing", icon: Search },
  ] },
  { label: "Outreach", items: [
    { title: "Dialer", description: "Your queue with script and answers.", url: "/rep/dialer", icon: Phone },
    { title: "Scripts & Objections", description: "Script, answers, messages, practice.", url: "/rep/playbook", icon: BookOpen },
  ] },
  { label: "Meetings", items: [
    { title: "My Prospects", description: "Everyone you booked and where they are.", url: "/rep/prospects", icon: Users },
    { title: "My Meetings", description: "Log outcomes for your meetings.", url: "/rep/meetings", icon: ShieldCheck },
    { title: "My Calendar", description: "Your week.", url: "/rep/calendar", icon: CalendarDays },
  ] },
  { label: "Onboarding", items: [
    { title: "Training Center", description: "The firm, the call, the rules.", url: "/rep/training", icon: GraduationCap },
  ] },
];
const PROFILE: NavItem = { title: "My Profile", description: "Your seat and account.", url: "/rep/profile", icon: UserCircle };
const PREVIEW_KEY = "nl-rep-preview";
const SEAT_KEY = "nl-rep-seat";

function RepSidebar({ seat, name }: { seat: RepSeat; name: string }) {
  const location = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const collapsed = state === "collapsed";
  const isActive = (url: string) => (url === "/rep" ? location.pathname === "/rep" : location.pathname === url || location.pathname.startsWith(url + "/"));
  const nav = useNavGroups("nl-rep-nav", GROUPS.find((g) => g.items.some((i) => isActive(i.url)))?.label || null, ["Leads", "Outreach"]);
  const item = (it: NavItem) => {
    const active = isActive(it.url);
    return (
      <SidebarMenuItem key={it.url}>
        <SidebarMenuButton asChild isActive={active} tooltip={collapsed ? it.title : undefined}
          className={`h-auto min-h-12 px-3 py-2 rounded-xl transition-all duration-200 group ${active ? "text-white" : "text-white/60 hover:text-white hover:bg-white/[0.08]"}`}
          style={active ? { background: "hsla(211,96%,60%,.18)", boxShadow: "0 0 18px -4px hsla(211,96%,60%,.25), inset 0 0 0 1px hsla(211,96%,60%,.15)" } : undefined}>
          <Link to={it.url} className="items-start">
            <it.icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span className="min-w-0"><span className="block text-[12px] font-semibold leading-4">{it.title}</span><span className="mt-0.5 block whitespace-normal text-[10px] font-normal leading-4 text-white/40">{it.description}</span></span>}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };
  const typeLabel = FIRM_TYPES.find((t) => t.k === seat.firm_type)?.l || "Firm";
  return (
    <Sidebar collapsible="icon" className="border-r-0 overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(170deg, hsl(218 30% 14%) 0%, hsl(220 35% 10%) 50%, hsl(222 40% 8%) 100%)" }} />
      <SidebarHeader className="p-3 relative z-10">
        <div className={`flex items-center gap-2.5 px-2 py-1 ${collapsed ? "justify-center" : ""}`}>
          <div className="h-8 w-8 shrink-0 rounded-xl flex items-center justify-center text-[12px] font-bold text-white" style={{ background: "hsla(152,62%,45%,.22)", boxShadow: "inset 0 0 0 1px hsla(152,62%,50%,.3)" }}>
            {(name || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}
          </div>
          {!collapsed && <div className="min-w-0"><span className="block truncate font-bold text-[13px] text-white">{name}</span><span className="block truncate text-[10px] text-white/40">{seat.business_name.replace(/ \(Demo\)$/, "")} · {typeLabel} · Sales</span></div>}
        </div>
      </SidebarHeader>
      <SidebarContent className="px-2 relative z-10 overflow-y-auto">
        <SidebarGroup className="py-0.5"><SidebarGroupContent><SidebarMenu>{TOP.map(item)}</SidebarMenu></SidebarGroupContent></SidebarGroup>
        {GROUPS.map((g) => (
          <SidebarGroup key={g.label} className="py-0.5">
            {!collapsed && (
              <button onClick={() => nav.toggle(g.label)} className="flex items-center justify-between w-full px-3 py-2 text-[10px] font-semibold uppercase tracking-widest text-white/40 hover:text-white/60">
                <span>{g.label}</span><ChevronDown className={`h-3 w-3 transition-transform ${nav.isOpen(g.label) ? "" : "-rotate-90"}`} />
              </button>
            )}
            {(collapsed || nav.isOpen(g.label)) && <SidebarGroupContent><SidebarMenu>{g.items.map(item)}</SidebarMenu></SidebarGroupContent>}
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="px-3 pb-3 relative z-10">
        <SidebarMenu>{item(PROFILE)}</SidebarMenu>
        <div className={`flex border-t border-white/10 pt-2 ${collapsed ? "justify-center" : "justify-end"}`}>
          <button type="button" onClick={toggleSidebar} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="flex h-9 w-9 items-center justify-center rounded-xl text-white/60 hover:text-white hover:bg-white/[0.08]">
            <ChevronLeft className={`h-4 w-4 transition-transform duration-300 ${collapsed ? "rotate-180" : ""}`} />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

function RepBell({ firmId, me }: { firmId: string; me: string }) {
  const navigate = useNavigate();
  const [items, setItems] = useState<{ k: string; t: string; to: string }[]>([]);
  useEffect(() => {
    let live = true;
    const load = async () => {
      const now = new Date().toISOString();
      const [cb, mo] = await Promise.all([
        db.from("firm_lead_pool").select("id", { count: "exact", head: true }).eq("client_id", firmId).eq("assigned_to", me).eq("status", "callback").lte("callback_at", now),
        db.from("firm_meetings").select("id", { count: "exact", head: true }).eq("client_id", firmId).eq("rep_id", me).is("outcome", null).lt("starts_at", now),
      ]);
      if (!live) return;
      const out = [];
      if (cb.count) out.push({ k: "cb", t: `${cb.count} callback${cb.count > 1 ? "s" : ""} due now`, to: "/rep/dialer" });
      if (mo.count) out.push({ k: "mo", t: `${mo.count} meeting outcome${mo.count > 1 ? "s" : ""} to log`, to: "/rep/meetings" });
      setItems(out);
    };
    load(); const i = setInterval(() => { if (!document.hidden) load(); }, 300_000);
    return () => { live = false; clearInterval(i); };
  }, [firmId, me]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Alerts" className="relative grid h-9 w-9 place-items-center rounded-lg text-white/60 hover:bg-white/[0.06] hover:text-white">
          <Bell className="h-4 w-4" />{!!items.length && <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[hsl(0,85%,60%)] px-1 text-[9px] font-bold text-white">{items.length}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 border-white/10 bg-[hsl(220,35%,10%)] p-2 text-white">
        {!items.length ? <p className="px-2 py-3 text-sm text-white/55">All caught up.</p> : items.map((x) => (
          <button key={x.k} onClick={() => navigate(x.to)} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-white/[0.06]">{x.t}</button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export default function RepLayout() {
  const { user, isSessionLoading, isAdmin, signOut } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [seats, setSeats] = useState<RepSeat[] | null>(null);
  const [seatId, setSeatId] = useState<string | null>(() => { try { return localStorage.getItem(SEAT_KEY); } catch { return null; } });
  const [preview, setPreview] = useState<{ firm: string; as: string; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      // Admin preview of one salesman (read-only).
      let pv: { firm: string; as: string } | null = null;
      const qp = params.get("preview"), qa = params.get("as");
      if (isAdmin && qp && qa) { pv = { firm: qp, as: qa }; try { sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(pv)); } catch { /* storage off */ } }
      else if (isAdmin) { try { pv = JSON.parse(sessionStorage.getItem(PREVIEW_KEY) || "null"); } catch { pv = null; } }
      if (isAdmin && pv) {
        const [{ data: c }, { data: r }] = await Promise.all([
          (supabase as any).from("clients").select("id, business_name, firm_type, service_package, active_steps").eq("id", pv.firm).maybeSingle(),
          db.from("firm_lead_rules").select("rep_name").eq("client_id", pv.firm).eq("rep_user_id", pv.as).maybeSingle(),
        ]);
        if (!c) { setErr("That firm wasn't found."); setSeats([]); return; }
        setPreview({ ...pv, name: r?.rep_name || "Salesman" });
        setSeats([{ client_id: c.id, business_name: c.business_name, firm_type: c.firm_type, service_package: c.service_package, active_steps: c.active_steps, full_name: r?.rep_name || "Salesman", role: "Sales rep" }]);
        setSeatId(c.id);
        return;
      }
      const { data, error } = await (supabase as any).rpc("my_firm_rep_seats");
      if (error) setErr(/function .* does not exist|schema cache/i.test(error.message) ? "The salesman portal is still being set up." : error.message);
      setSeats((data || []) as RepSeat[]);
    })();
  }, [user, isAdmin, params]); // eslint-disable-line react-hooks/exhaustive-deps

  const seat = useMemo(() => (seats || []).find((s) => s.client_id === seatId) || (seats || [])[0] || null, [seats, seatId]);
  useEffect(() => { if (seat && !preview) { try { localStorage.setItem(SEAT_KEY, seat.client_id); } catch { /* storage off */ } } }, [seat, preview]);

  if (isSessionLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  if (seats === null) return <><NeuralBackground /><div className="relative z-[1] grid min-h-screen place-items-center text-sm text-white/50">Loading your account…</div></>;
  if (!seat) {
    return (
      <><NeuralBackground />
        <div className="relative z-[1] grid min-h-screen place-items-center p-6">
          <div className="max-w-md rounded-2xl border border-white/10 bg-[hsla(222,44%,7%,.9)] p-8 text-center backdrop-blur-xl">
            <h1 className="text-xl font-bold text-white">No salesman seat yet</h1>
            <p className="mt-2 text-sm text-white/55">{err || `Ask your firm to add ${user.email} as a salesman. Once they do, sign in again with this email.`}</p>
            <div className="mt-5 flex justify-center gap-2">
              {isAdmin && <button onClick={() => navigate("/firm")} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/80">Firm workspaces</button>}
              <button onClick={async () => { await signOut(); navigate("/auth"); }} className="rounded-lg bg-[hsl(211,96%,55%)] px-3 py-2 text-xs font-semibold text-white">Sign out</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  const me = preview ? preview.as : user.id;
  const name = preview ? preview.name : seat.full_name || (user.user_metadata?.full_name as string) || (user.email || "").split("@")[0];
  const firm = { id: seat.client_id, business_name: seat.business_name, firm_type: seat.firm_type, service_package: seat.service_package, active_steps: seat.active_steps };
  const steps = seat.active_steps?.length ? seat.active_steps : [1, 2, 3];
  const words = firmWords(seat.firm_type);
  const exitPreview = () => { try { sessionStorage.removeItem(PREVIEW_KEY); } catch { /* storage off */ } navigate("/firm/team"); };

  return (
    <FirmCtxProvider value={{ firm, steps, words }}>
      <RepCtx.Provider value={{ me, name, seat, preview: !!preview }}>
        <SidebarProvider>
          <NeuralBackground />
          <div className="nl-shell firm-shell relative z-[1] min-h-screen flex w-full">
            <RepSidebar seat={seat} name={name} />
            <div className="flex-1 flex flex-col min-w-0">
              {preview && (
                <div className="flex items-center justify-between gap-3 bg-amber-500/90 px-4 py-1.5 text-xs font-semibold text-black">
                  <span className="flex items-center gap-2"><Eye className="h-3.5 w-3.5" /> Previewing {preview.name}'s salesman account (read only)</span>
                  <button onClick={exitPreview} className="rounded bg-black/20 px-2 py-0.5 hover:bg-black/30">Exit preview</button>
                </div>
              )}
              <header className="sticky top-0 z-20 h-14 flex items-center justify-between px-3 sm:px-6 shrink-0 border-b" style={{ background: "hsla(218,42%,8%,.97)", backdropFilter: "blur(28px) saturate(1.6)", borderColor: "hsla(211,96%,60%,.12)" }}>
                <div className="flex items-center gap-2 min-w-0">
                  <SidebarTrigger className="shrink-0 h-9 w-9 text-white/60 hover:text-white" />
                  <div className="h-6 w-6 rounded-md flex items-center justify-center" style={{ background: "linear-gradient(135deg, hsl(211 96% 56%), hsl(197 92% 68%))" }}><Zap className="h-3 w-3 text-white" /></div>
                  <span className="truncate text-xs font-bold text-white/80">{seat.business_name.replace(/ \(Demo\)$/, "")}</span>
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">Sales</span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-3">
                  {(seats?.length || 0) > 1 && !preview && (
                    <select value={seat.client_id} onChange={(e) => { setSeatId(e.target.value); navigate("/rep"); }} className="max-w-[200px] rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white">
                      {(seats || []).map((s) => <option key={s.client_id} value={s.client_id} className="bg-[hsl(220,35%,12%)]">{s.business_name}</option>)}
                    </select>
                  )}
                  <RepBell firmId={seat.client_id} me={me} />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" aria-label="Account menu" className="h-8 w-8 rounded-full flex items-center justify-center" style={{ background: "linear-gradient(135deg, hsl(152 62% 50%), hsl(197 92% 58%))" }}>
                        <span className="text-xs font-bold text-white">{(name || "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</span>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => navigate("/rep/profile")}><UserCircle className="h-4 w-4 mr-2" /> My profile</DropdownMenuItem>
                      {preview && <DropdownMenuItem onClick={exitPreview}><Eye className="h-4 w-4 mr-2" /> Exit preview</DropdownMenuItem>}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={async () => { await signOut(); navigate("/auth"); }} className="text-red-500 focus:text-red-500"><LogOut className="h-4 w-4 mr-2" /> Sign out</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </header>
              <DbDownBanner />
              <main className="flex-1 min-w-0 overflow-auto">
                <div key={seat.client_id + location.pathname} className="animate-fade-in w-full p-4 pb-24 sm:p-6 md:pb-6 lg:p-10"><Outlet /></div>
              </main>
              {/* Phone: the five things a salesman uses all day, one tap away. */}
              <nav className="grid-preserve fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 bg-[hsla(218,42%,8%,.97)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
                {[{ t: "Today", u: "/rep", i: BarChart3 }, { t: "Leads", u: "/rep/leads", i: ClipboardList }, { t: "Dial", u: "/rep/dialer", i: Phone }, { t: "Meetings", u: "/rep/meetings", i: ShieldCheck }, { t: "Scripts", u: "/rep/playbook", i: BookOpen }].map((x) => {
                  const on = x.u === "/rep" ? location.pathname === "/rep" : location.pathname.startsWith(x.u);
                  return (
                    <Link key={x.u} to={x.u} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold ${on ? "text-white" : "text-white/45"}`}>
                      <span className={`grid h-8 w-12 place-items-center rounded-full ${on ? (x.u === "/rep/dialer" ? "bg-[hsl(152,62%,42%)]" : "bg-[hsla(211,96%,60%,.2)]") : x.u === "/rep/dialer" ? "bg-[hsla(152,62%,42%,.25)]" : ""}`}><x.i className="h-4 w-4" /></span>{x.t}
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        </SidebarProvider>
      </RepCtx.Provider>
    </FirmCtxProvider>
  );
}
