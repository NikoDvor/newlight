import { PageErrorBoundary } from "@/components/ChunkErrorBoundary";
// Firm account (Dec 15 2026 restart): NewLight's admin layout, sidebar and pages, limited to one firm.
// The firm's package · Activation Meeting (4) decides which admin modules show; its firm type decides the wording.
// Data scoping is done once, in src/lib/accountScope.ts — pages render only after the scope is set.
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Building2, ChevronDown, Eye, Lock, LogOut, ShieldCheck, UserCircle, Zap } from "lucide-react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AdminSidebar } from "@/components/AdminSidebar";
import NeuralBackground from "@/components/fx/NeuralBackground";
import { DbDownBanner } from "@/components/DbDownBanner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import SupportButton from "@/components/support/SupportButton";
import { FirmBell } from "@/components/firm/FirmBell";
import FirmGetStarted from "@/components/firm/FirmGetStarted";
import { AppTour } from "@/components/tour/AppTour";
import { GuideTour } from "@/components/guide/GuideTour";
import { GuideSearch } from "@/components/guide/GuideSearch";
import { supabase } from "@/integrations/supabase/client";
import { FIRM_TYPES, PACKAGES, type FirmTypeKey } from "@/lib/subAccountPlan";
import { firmNavGroups, firmSteps, moduleAllowed } from "@/lib/firmAdminNav";
import { firmPositions, isSalesperson, moduleForPath, positionHome, setCustomAccess, type CustomPosition, positionName } from "@/lib/firmModules";
import { DEMO_PKGS, demoLocked, getDemoPkg, pkgLabelOf, setDemoPkg, unlockedBy } from "@/lib/demoPackage";
import type { PackageKey } from "@/lib/packages";
import { PaymentDueBand } from "@/components/firm/FirmPayment";
import { useIdleSignOut } from "@/components/firm/FirmMfa";
import { TwoStepScreen, useStaffTwoStep, useTwoStep } from "@/components/firm/FirmTwoStep";
import { applyBrand, cleanBrand, rememberBrand, resetBrand, type FirmBrand } from "@/lib/firmBrand";
import { watchFirmWords } from "@/lib/firmWords";
import { setViewAs, useViewAs, viewAsParts, SELLS_SUFFIX, getViewPerson, setViewPerson } from "@/lib/firmViewAs";
import { WorkspaceContext } from "@/contexts/WorkspaceContext";
import { repWords } from "@/lib/firmWorkspace";
import { FirmSessionContext, effectivePosition, managesTeam, type FirmSession } from "@/lib/firmTeam";
import { guardAddDnc, guardSetCallApp, parseStates, startDialGuard, type GuardData } from "@/lib/firmDialGuard";
import { toast } from "sonner";
import { RecruiterSideScope } from "@/components/firm/RecruiterSideSwitch";
import { setCustomOutcomes } from "@/lib/bdrOutcomes";
import { deviceCallApp, effectiveCallApp, isMobileUA, setDeviceCallApp } from "@/lib/callApp";
import { getAccountScope, onFirmDnc, setAccountScope, type AccountScope } from "@/lib/accountScope";

// Recruiter pages with the Hiring firms / Candidates / Both switch (Dec 30–31 2026, Niko): numbers pages say
// "Numbers for", lead pages say "Show".
const SIDE_LEAD_PAGES = ["/firm/my/lead-organization", "/firm/lead-organization", "/firm/my/leads", "/firm/my/dialer"];
function sideLabel(path: string): string | null {
  if (path === "/firm" || path.startsWith("/firm/statistics")) return "Numbers for";
  return SIDE_LEAD_PAGES.some((p) => path === p || path.startsWith(p + "/")) ? "Show" : null;
}

interface FirmRow { id: string; business_name: string; firm_type: string | null; service_package: string | null; active_steps: number[] | null; is_demo?: boolean | null }
const LAST = "nl-firm-last";
const typeLabel = (t: string | null) => (t === "agency" ? "Marketing agency" : FIRM_TYPES.find((x) => x.k === t)?.l || "Firm");
const pkgLabel = (p: string | null) => PACKAGES.find((x) => x.k === p)?.l || "";

export default function FirmAdminLayout() {
  const { user, isAdmin, isSessionLoading, signOut, userRole } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [firms, setFirms] = useState<FirmRow[] | null>(null);
  // Dec 28 2026: /firm?open=<firm id>[&as=<position>] opens a firm directly (staff links, walkthroughs); access is still
  // decided by the database, so a link to a firm you can't open shows nothing.
  const [firmId, setFirmId] = useState<string | null>(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const open = q.get("open");
      if (open && /^[0-9a-f-]{36}$/i.test(open)) {
        sessionStorage.setItem(LAST, open);
        if (q.has("as")) setViewAs(q.get("as") || null);
        q.delete("open"); q.delete("as");
        history.replaceState(null, "", window.location.pathname + (q.toString() ? `?${q}` : ""));
        return open;
      }
      return sessionStorage.getItem(LAST);
    } catch { return null; }
  });

  // The firm list is read once on arrival, before a firm is open (scope is null until firms load).
  // RLS limits non-admins to their own firm.
  useEffect(() => {
    if (!user) return;
    (supabase as any).from("clients").select("id, business_name, firm_type, service_package, active_steps, is_demo, status")
      .not("firm_type", "is", null).order("business_name")
      .then(({ data }: any) => setFirms((data || []) as FirmRow[]));
  }, [user]);

  const firm = useMemo(() => {
    if (!firms) return null;
    return firms.find((f) => f.id === firmId) || (!isAdmin && firms.length === 1 ? firms[0] : null);
  }, [firms, firmId, isAdmin]);
  const firmType = (firm?.firm_type || "ria") as FirmTypeKey;
  const steps = useMemo(() => firmSteps(firm?.active_steps, firm?.service_package), [firm]);

  // The scope is set during render (before any page below renders or fetches) and cleared when the firm
  // account closes. Pages render only once it exists.
  // Dec 17 2026: a salesman may open his own booked prospects' demo accounts, view-only (database rules allow
  // nothing else); the scope's readOnly makes every save in the app say so instead of failing.
  const salesmanDemo = !isAdmin && userRole === "marketing_staff" && !!firm?.is_demo;
  // Dec 30 2026 (Niko): an admin viewing as one of the firm's people (View as → a person): look-only, their own data.
  useViewAs(); // re-render when the preview changes (the person is stored with it)
  // Dec 31 2026 (Niko): the firm's owner can also switch into one of their live salespeople's accounts to see what
  // they see (their own leads, calendar and numbers). Database rules still limit everything to this firm.
  const ownerViewer = !isAdmin && userRole === "client_owner";
  const vp = isAdmin || ownerViewer ? getViewPerson() : null;
  const asUserId = vp && firm && vp.client_id === firm.id ? vp.user_id : null;
  const scope = useMemo<AccountScope | null>(() => (firm ? { clientId: firm.id, name: firm.business_name, firmType, steps, readOnly: salesmanDemo, asUserId, isDemo: !!firm.is_demo } : null), [firm, firmType, steps, salesmanDemo, asUserId]);
  if (scope && getAccountScope() !== scope) setAccountScope(scope);
  useLayoutEffect(() => {
    setAccountScope(scope);
    if (scope) { try { sessionStorage.setItem(LAST, scope.clientId); } catch { /* storage off */ } }
    return () => setAccountScope(null);
  }, [scope]);

  // Each firm gets its own query cache, so nothing cached on an admin page can show here.
  const queryClient = useMemo(() => new QueryClient(), [scope]);
  // Shared sales pages say "Discovery Meeting (1)", "Pay & Sign": plain steps for a firm (NewLight Account keeps NewLight's words).
  const [mainEl, mainRef] = useState<HTMLElement | null>(null);
  const plainWords = !!scope && scope.firmType !== "agency";
  useEffect(() => { if (plainWords && mainEl) return watchFirmWords(mainEl, repWords(scope?.firmType), scope?.firmType); }, [plainWords, mainEl, scope?.clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Whose access limits the app: a firm user's own position (Positions & Access), or for NewLight admins a
  // "View as" preview. The scope is set above, so this read is limited to the firm.
  const viewAsRaw = useViewAs();
  const { position: viewAs, sells: viewAsSells } = viewAsParts(viewAsRaw);
  // Dec 26 2026: the firm's own positions and each person's extras (migration 0103) load into the access store.
  const [accessVer, setAccessVer] = useState(0);
  const positions = useMemo(() => firmPositions(firmType), [firmType, accessVer]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dec 30 2026: the firm's people with a login, for View as → a person (admins only).
  const [people, setPeople] = useState<{ user_id: string; full_name: string | null; email: string; position: string; sells: boolean | null }[]>([]);
  useEffect(() => {
    if ((!isAdmin && !ownerViewer) || !firm?.id) { setPeople([]); return; }
    (supabase as any).from("firm_team_members").select("user_id, full_name, email, position, sells, status").eq("client_id", firm.id).not("user_id", "is", null)
      .then(({ data }: any) => setPeople(((data || []) as any[]).filter((m) => m.status !== "removed")));
  }, [isAdmin, ownerViewer, firm?.id, accessVer]);
  // Dec 30 2026 (Niko): an admin opening a LIVE firm (any way in: switcher, Open a firm, Switch firm) lands as its
  // owner, with the owner's own data — once per firm per tab, so "Everything" or another View as choice sticks.
  useEffect(() => {
    if (!isAdmin || !firm || firm.is_demo || !people.length) return;
    const key = `nl-firm-auto-owner-${firm.id}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { return; }
    if (getViewPerson()?.client_id === firm.id) return;
    const owner = people.find((m) => /owner|principal|founder/i.test(String(m.position)));
    if (!owner) return;
    setViewPerson({ user_id: owner.user_id, name: owner.full_name || owner.email, position: owner.position, sells: !!owner.sells, client_id: firm.id });
    setViewAs(owner.position + (owner.sells ? SELLS_SUFFIX : ""));
  }, [isAdmin, firm, people]);
  // Dec 23 2026 (Niko): two-step sign-in by email or text code, only when the firm turned it on (owner only or
  // everyone; Form 4 or Settings → Team logins). NewLight staff are never asked. Idle sign-out goes with it.
  // Dec 26 2026 (Niko, white label): the firm's logo in the sidebar, its name/icon/color on the tab and the installed app.
  // Firm people's devices remember it so the sign-in pages open in the firm's look; staff devices don't.
  const [brand, setBrand] = useState<FirmBrand | null>(null);
  useEffect(() => {
    if (!firm) return;
    let live = true;
    (supabase as any).rpc("get_public_firm_login", { _slug_or_domain: firm.id }).then(({ data }: any) => {
      if (!live) return;
      const b = cleanBrand(data);
      setBrand(b); applyBrand(b);
      if (b && !isAdmin) rememberBrand(b);
    });
    return () => { live = false; resetBrand(); };
  }, [firm?.id, isAdmin]);
  const twoStep = useTwoStep(!isAdmin && firm ? firm.id : null, user?.id);
  const staffStep = useStaffTwoStep(isAdmin, user?.id);
  const mfa = { state: twoStep.state };
  useIdleSignOut(twoStep.info.required, signOut);
  const mfaOk = mfa.state === "ok";
  // Dec 26 2026: NewLight staff opening the account are logged too (support access), so the firm's sign-in record
  // and exam export show every visit. Boards that measure the firm's own use count only its team members.
  useEffect(() => {
    if (!mfaOk || !scope || !user) return;
    (supabase as any).rpc("firm_log_login", { p_client_id: scope.clientId, p_user_agent: navigator.userAgent }).then(() => {}, () => {});
  }, [mfaOk, scope, user]);
  const [me, setMe] = useState<{ firm: string; position: string | null; title: string | null; sells: boolean } | null>(null);
  useEffect(() => {
    if (!scope || !user?.email || !mfaOk) return;
    let live = true;
    Promise.all([
      (supabase as any).from("firm_team_members").select("*").ilike("email", user.email).neq("status", "removed").limit(1).maybeSingle(),
      (supabase as any).from("firm_positions").select("*").order("sort"),
    ]).then(([{ data }, { data: pos }]: any) => {
        if (!live) return;
        setCustomAccess((pos || []) as CustomPosition[], data?.position && !isAdmin
          ? { position: data.position, extra: data.extra_modules || [], removed: data.removed_modules || [] } : null);
        setAccessVer((v) => v + 1);
        setMe({ firm: scope.clientId, position: data?.position || null, title: data?.title || null, sells: !!data?.sells });
        // Dec 22 2026: the first time an invited person opens the firm account, their status turns Active.
        if (data?.status === "invited") (supabase as any).rpc("firm_mark_me_active", { p_client_id: scope.clientId }).then(() => {}, () => {});
      });
    return () => { live = false; };
  }, [scope, user?.email, mfaOk, isAdmin]);
  useEffect(() => () => setCustomAccess([], null), [scope?.clientId]);
  const myPosition = me && me.firm === firm?.id ? me.position : null;
  // A NewLight admin previewing a position sees it without the "works own leads" extra.
  const mySells = (!!(me && me.firm === firm?.id && me.sells) && !(isAdmin && !!viewAs)) || (isAdmin && viewAsSells);

  // The firm's own Dialer buttons (Dec 31 2026, Niko): Training → Call buttons saves firm_templates 'call_outcomes'.
  useEffect(() => {
    if (!scope?.clientId || !mfaOk) return;
    (supabase as any).from("firm_templates").select("content").eq("client_id", scope.clientId).eq("kind", "call_outcomes").maybeSingle()
      .then(({ data }: any) => setCustomOutcomes(data?.content && typeof data.content === "object" ? data.content : null)).catch(() => {});
    return () => setCustomOutcomes(null);
  }, [scope?.clientId, mfaOk]);
  // Call links in the firm account (Dec 31 2026, Niko): no dialing restrictions; the guard only routes calls to the firm's call app.
  useEffect(() => {
    if (!scope || !user || !mfaOk) return;
    const load = async (): Promise<GuardData> => {
      const { data: cs } = await (supabase as any).from("firm_compliance_settings").select("dialer_settings").maybeSingle();
      return { dnc: new Set<string>(), leadState: new Map<string, string>(), licensed: null, start: "00:00", end: "24:00", registry: null,
        callApp: effectiveCallApp(cs?.dialer_settings?.call_app === "ringcentral" ? "ringcentral" : "phone", deviceCallApp(), isMobileUA(navigator.userAgent)) };
    };
    const stop = startDialGuard(load, (reasons) => toast.error("Call blocked", { description: reasons.join(" · ") }),
      (tel) => toast.warning("RingCentral didn't open", {
        description: "Is the RingCentral app installed and signed in on this device? Call this one with your phone's app, or tap \"Phone\" next to \"Call with\" in the Dialer so this device always uses it.",
        action: { label: "Use my phone's app", onClick: () => { setDeviceCallApp("phone"); guardSetCallApp("phone"); window.dispatchEvent(new Event("nl-call-app")); window.location.href = tel; } }, duration: 12000,
      }));
    const off = onFirmDnc(guardAddDnc);
    return () => { off(); stop(); };
  }, [scope, user, mfaOk]);
  const ownerPreview = ownerViewer && asUserId && vp ? vp.position : null;
  const position = ownerPreview || effectivePosition({ isAdmin, preview: viewAs && positions.includes(viewAs) ? viewAs : null, myPosition, isOwnerRole: userRole === "client_owner" });
  const session = useMemo<FirmSession>(() => ({ position, myPosition, previewing: (isAdmin && !!position) || !!ownerPreview, canManageTeam: ownerPreview ? managesTeam(ownerPreview) : isAdmin || managesTeam(myPosition) || userRole === "client_owner", sells: ownerPreview ? !!vp?.sells || isSalesperson(ownerPreview) : mySells, title: me?.title || null }), [position, myPosition, isAdmin, userRole, mySells, me?.title, ownerPreview, vp?.sells]);
  // Dec 18 2026 (Niko): an Enterprise demo always shows the Enterprise UI; picking Growth or Command Center (here, in the
  // Demo or in the Calculator) locks what that package lacks: still visible, faded, with a lock.
  const [demoPkg, setDemoPkgState] = useState<PackageKey>(getDemoPkg);
  useEffect(() => { const on = (e: Event) => setDemoPkgState((e as CustomEvent).detail as PackageKey); window.addEventListener("nl-demo-pkg", on); return () => window.removeEventListener("nl-demo-pkg", on); }, []);
  const fullDemo = !!firm?.is_demo && [1, 2, 3].every((s) => steps.includes(s));
  const lockPkg: PackageKey | null = fullDemo && demoPkg !== "enterprise" ? demoPkg : null;
  const groups = useMemo(() => (firm ? firmNavGroups(firmType, steps, position, lockPkg, session.sells) : []), [firm, steps, firmType, position, lockPkg, session.sells, accessVer]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isSessionLoading) return null;
  if (!user || !user.email_confirmed_at) return <Navigate to="/auth" replace />;

  if (!firm) {
    return (
      <><NeuralBackground />
        <div className="nl-shell relative z-[1] min-h-screen p-4 sm:p-10">
          <div className="mx-auto max-w-4xl">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[hsl(197,92%,68%)]/80">Firm accounts</p>
                <h1 className="text-2xl font-bold text-white">Open a firm</h1>
                <p className="mt-1 text-sm text-white/50">Each firm sees NewLight's admin, trimmed to its package.</p>
              </div>
              {isAdmin && <div className="flex gap-2">
                <button onClick={() => navigate("/admin/firm-activation")} className="rounded-lg px-3 py-2 text-xs font-semibold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>+ Activate a firm</button>
                <button onClick={() => navigate("/admin")} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70">NewLight admin</button>
              </div>}
            </div>
            {firms === null && <p className="text-sm text-white/40">Loading…</p>}
            {firms?.length === 0 && <p className="text-sm text-white/40">{isAdmin ? "No firms yet. Activate one on Activation Meeting (4) with a firm type." : "Your account isn't linked to a firm yet. Ask your NewLight contact."}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {(firms || []).filter((f: any) => f.status !== "archived" || f.id === firmId).map((f) => (
                <button key={f.id} onClick={() => setFirmId(f.id)} className="rounded-xl border border-white/10 p-4 text-left transition-colors hover:border-[hsl(211,96%,60%)]/50" style={{ background: "hsla(218,42%,10%,.75)" }}>
                  <p className="font-semibold text-white">{f.business_name}</p>
                  <p className="mt-1 text-xs text-white/50">{typeLabel(f.firm_type)} · {pkgLabel(f.service_package) || "No package"}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </>
    );
  }

  // Dec 28 2026: NewLight staff opening a firm directly pass the same staff code first (12-hour session).
  if (isAdmin && staffStep.state !== "ok") {
    if (staffStep.state === "checking") return null;
    return <><NeuralBackground /><div className="relative z-[1]"><TwoStepScreen staff clientId={null} method="email" onDone={() => void staffStep.recheck()} onSignOut={() => void signOut()} /></div></>;
  }
  if (twoStep.state !== "ok") {
    if (twoStep.state === "checking") return null;
    return <><NeuralBackground /><div className="relative z-[1]"><TwoStepScreen clientId={firm!.id} method={twoStep.info.method} onDone={() => void twoStep.recheck()} onSignOut={() => void signOut()} /></div></>;
  }

  const allowed = moduleAllowed(location.pathname, steps, firmType, position, session.sells);
  const pageModule = lockPkg ? moduleForPath(location.pathname, firmType) : null;
  const pageLocked = !!pageModule && !!lockPkg && demoLocked(pageModule.steps, lockPkg);
  // Salespeople start on their own pipeline, not the firm's dashboard.
  if (isSalesperson(position) && (location.pathname === "/firm" || location.pathname === "/firm/")) return <Navigate to="/firm/my" replace />;
  // Growth-only firms have no sales pipeline: they start on the AI Growth Advisor.
  if (!steps.includes(3) && (location.pathname === "/firm" || location.pathname === "/firm/")) return <Navigate to="/firm/growth" replace />;

  return (
    <SidebarProvider>
      <NeuralBackground />
      <div className="nl-shell relative z-[1] min-h-screen flex w-full">
        <AdminSidebar groups={groups} root="/firm" brandColor={brand?.color || null} brandLogo={brand?.logo || null} brandTitle={brand?.name || firm.business_name} brandSubtitle={`${typeLabel(firm.firm_type)} · ${pkgLabel(firm.service_package)}`} />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center justify-between px-3 sm:px-6 shrink-0 border-b relative z-10" style={{
            background: "hsla(218,42%,8%,.97)", backdropFilter: "blur(28px) saturate(1.6)",
            borderColor: "hsla(211,96%,60%,.12)", boxShadow: "0 1px 0 0 hsla(211,96%,60%,.06), 0 4px 20px -4px hsla(0,0%,0%,.3)",
          }}>
            <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
              <SidebarTrigger className="shrink-0 h-9 w-9 text-white/60 hover:text-white transition-colors" />
              <div className="flex min-w-0 items-center gap-2">
                <div className="hidden sm:flex h-6 w-6 shrink-0 rounded-md items-center justify-center" style={{ background: "linear-gradient(135deg, hsl(211 96% 56%), hsl(197 92% 68%))", boxShadow: "0 0 14px -2px hsla(211,96%,60%,.4)" }}>
                  <Zap className="h-3 w-3 text-white" />
                </div>
                <span className="truncate text-xs font-bold tracking-tight text-white/80">{firm.business_name}</span>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
              <GuideSearch variant="admin" />
              {isAdmin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className={`flex max-w-[9rem] sm:max-w-[14rem] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${position ? "border-amber-400/40 text-amber-200" : "border-white/10 text-white/70 hover:text-white"}`}>
                      <Eye className="h-3.5 w-3.5 shrink-0" /><span className="hidden sm:inline truncate">{asUserId && vp ? `As ${vp.name}` : position ? `${positionName(position, firmType)}${viewAsSells ? " + own leads" : ""}` : "View as"}</span><ChevronDown className="hidden sm:block h-3 w-3 shrink-0" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[min(18rem,calc(100vw-1rem))]">
                    <DropdownMenuLabel>Preview the app as a position</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => { setViewAs(null); navigate("/firm"); }}>Everything (no position)</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {/* Dec 23 2026: switching position lands on that position's home, not a page it can't open. */}
                    {positions.map((p) => <DropdownMenuItem key={p} onClick={() => { setViewPerson(null); setViewAs(p); navigate(positionHome(p)); }}>{positionName(p, firmType)}</DropdownMenuItem>)}
                    {/* Dec 30 2026: an owner who also works their own leads (how a recruiter's owner is set up). */}
                    {firm?.is_demo && positions.filter((p) => /owner/i.test(p)).map((p) => <DropdownMenuItem key={p + "+s"} onClick={() => { setViewPerson(null); setViewAs(p + SELLS_SUFFIX); navigate("/firm"); }}>{positionName(p, firmType)} + works own leads</DropdownMenuItem>)}
                    {/* Dec 30 2026: see exactly what one person sees, with their own leads, calendar and numbers. Look-only. */}
                    {people.length > 0 && <><DropdownMenuSeparator /><DropdownMenuLabel>View as a person (look only)</DropdownMenuLabel></>}
                    {people.map((m) => (
                      <DropdownMenuItem key={m.user_id} onClick={() => { setViewPerson({ user_id: m.user_id, name: m.full_name || m.email, position: m.position, sells: !!m.sells, client_id: firm!.id }); setViewAs(m.position + (m.sells ? SELLS_SUFFIX : "")); navigate("/firm"); }}>
                        {m.full_name || m.email}<span className="ml-1 text-white/45">· {positionName(m.position, firmType)}{m.sells ? " + own leads" : ""}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {ownerViewer && people.some((m) => m.user_id !== user?.id && !/owner|principal/i.test(String(m.position))) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className={`flex max-w-[9rem] sm:max-w-[14rem] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${asUserId ? "border-amber-400/40 text-amber-200" : "border-white/10 text-white/70 hover:text-white"}`}>
                      <Eye className="h-3.5 w-3.5 shrink-0" /><span className="hidden sm:inline truncate">{asUserId && vp ? `As ${vp.name}` : "My view"}</span><ChevronDown className="hidden sm:block h-3 w-3 shrink-0" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[min(18rem,calc(100vw-1rem))]">
                    <DropdownMenuItem onClick={() => { setViewPerson(null); setViewAs(null); navigate("/firm"); }}>My view (owner)</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>See what a team member sees</DropdownMenuLabel>
                    {people.filter((m) => m.user_id !== user?.id && !/owner|principal/i.test(String(m.position))).map((m) => (
                      <DropdownMenuItem key={m.user_id} onClick={() => { setViewPerson({ user_id: m.user_id, name: m.full_name || m.email, position: m.position, sells: !!m.sells, client_id: firm!.id }); setViewAs(m.position + (m.sells ? SELLS_SUFFIX : "")); navigate(positionHome(m.position)); }}>
                        {m.full_name || m.email}<span className="ml-1 text-white/45">· {positionName(m.position, firmType)}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {scope && <FirmBell clientId={scope.clientId} userId={user?.id || null} managers={session.canManageTeam || isAdmin} />}
              {scope && <SupportButton />}
              {(isAdmin || (firms?.length || 0) > 1) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-white/70 hover:text-white">
                      <Building2 className="h-3.5 w-3.5" /><span className="hidden sm:inline">Switch firm</span><ChevronDown className="hidden sm:block h-3 w-3" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[min(18rem,calc(100vw-1rem))]">
                    <DropdownMenuLabel>Firms</DropdownMenuLabel>
                    {(firms || []).filter((f: any) => f.status !== "archived" || f.id === firmId).map((f) => (
                      <DropdownMenuItem key={f.id} onClick={() => { setFirmId(f.id); navigate("/firm"); }}>
                        <span className="truncate">{f.business_name}</span><span className="ml-auto pl-2 text-[10px] text-muted-foreground">{typeLabel(f.firm_type)}</span>
                      </DropdownMenuItem>
                    ))}
                    {isAdmin && <><DropdownMenuSeparator /><DropdownMenuItem onClick={() => { setAccountScope(null); navigate("/admin"); }}><ShieldCheck className="h-4 w-4 mr-2" /> NewLight admin</DropdownMenuItem></>}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" title="Account" aria-label="Account menu" className="h-8 w-8 rounded-full flex items-center justify-center transition-transform hover:scale-105" style={{ background: "linear-gradient(135deg, hsl(197 92% 68%), hsl(217 90% 58%))", boxShadow: "0 2px 16px -3px hsla(211,96%,56%,.4)" }}>
                    <span className="text-xs font-bold text-white">{firm.business_name.slice(0, 2).toUpperCase()}</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onClick={() => navigate("/account-security")}><UserCircle className="h-4 w-4 mr-2" /> My account</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={signOut} className="text-red-500 focus:text-red-500"><LogOut className="h-4 w-4 mr-2" /> Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          {/* The firm's next payment to NewLight: owners and managers (and NewLight, unless previewing a salesperson). */}
          {scope && allowed && session.canManageTeam && !(session.previewing && isSalesperson(position)) && (
            <QueryClientProvider client={queryClient}><PaymentDueBand /></QueryClientProvider>
          )}
          {asUserId && vp && (
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-xs sm:px-6" style={{ background: "hsla(197,100%,50%,.10)", borderColor: "hsla(197,100%,60%,.35)" }}>
              <Eye className="h-3.5 w-3.5 text-sky-300" />
              <span className="flex-1 min-w-[200px] text-white/85"><b>{ownerViewer ? "Viewing" : "Managing"} as {vp.name}</b>: exactly what they see, with their own leads and calendar. Changes you make save to their account. Your visit and changes don't show in their History.</span>
              <button type="button" onClick={() => { setViewPerson(null); setViewAs(null); navigate("/firm"); }} className="rounded-md border border-white/20 px-2 py-0.5 font-semibold text-white/80 hover:text-white">Stop viewing</button>
            </div>
          )}
          {firm.is_demo && (
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-xs sm:px-6" style={{ background: "hsla(38,92%,50%,.10)", borderColor: "hsla(38,92%,55%,.35)" }}>
              <Eye className="h-3.5 w-3.5 text-amber-300" />
              <span className="flex-1 min-w-[200px] text-white/85"><b>{salesmanDemo ? "View-only demo" : "Demo"}</b> of {firm.business_name.replace(/\s*·\s*\w[\w ]*\(Demo\)$/, "")}'s account, {firmType === "recruiter" ? "with sample Dialer leads" : "with sample clients"}.</span>
              {fullDemo && (
                <span className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/15 p-0.5" role="tablist" aria-label="Show as package">
                  <span className="hidden px-1.5 text-white/55 sm:inline">Show as</span>
                  {DEMO_PKGS.map((p) => (
                    <button key={p.k} type="button" onClick={() => { setDemoPkg(p.k); setDemoPkgState(p.k); }}
                      className={`whitespace-nowrap rounded-md px-2 py-0.5 font-semibold ${demoPkg === p.k ? "bg-white/15 text-white" : "text-white/55 hover:text-white"}`}>{p.l}</button>
                  ))}
                </span>
              )}
              <button onClick={() => { setAccountScope(null); navigate(isAdmin ? "/admin/clients" : "/employee/demo"); }} className="rounded-md border border-white/20 px-2.5 py-1 font-semibold text-white/80 hover:text-white">{isAdmin ? "Back to admin" : "Back to Demo"}</button>
            </div>
          )}
          <DbDownBanner />
          <AppTour />
          {/* Opens by itself on a firm person's first sign-in; never for NewLight staff or demos. */}
          <GuideTour portal="firm" isStaff={isAdmin || !(me && me.firm === firm.id)} />
          <main ref={mainRef} className="flex-1 min-w-0 overflow-auto nl-dark-bg relative flex flex-col">
            <div key={location.pathname} className="animate-fade-in w-full min-w-0 p-4 sm:p-6 lg:p-10 relative z-1 flex-1">
              {scope && (
                allowed
                  ? <QueryClientProvider client={queryClient}><FirmSessionContext.Provider value={session}>
                      {/* Owners and managers see what's left to set up on the dashboard (not while previewing a position). */}
                      {(location.pathname === "/firm" || (location.pathname === "/firm/growth" && !steps.includes(3))) && session.canManageTeam && !session.previewing && !firm.is_demo && <FirmGetStarted key={`gs-${firm.id}`} />}
                      {pageLocked ? (
                        <div className="relative">
                          <div className="pointer-events-none select-none opacity-30 blur-[1.5px]" aria-hidden><Outlet key={firm.id} /></div>
                          <div className="absolute inset-x-0 top-24 flex justify-center">
                            <div className="max-w-sm rounded-2xl border border-amber-300/40 p-6 text-center shadow-2xl" style={{ background: "hsla(218,42%,9%,.95)" }}>
                              <Lock className="mx-auto h-8 w-8 text-amber-300" />
                              <p className="mt-2 text-lg font-bold text-white">Not in {pkgLabelOf(lockPkg!)}</p>
                              <p className="mt-1 text-sm text-white/65">{pageModule!.title} comes with {unlockedBy(pageModule!.steps)}.</p>
                              <button type="button" onClick={() => { setDemoPkg("enterprise"); setDemoPkgState("enterprise"); }} className="mt-4 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>Show as Enterprise</button>
                            </div>
                          </div>
                        </div>
                      ) : <PageErrorBoundary><AsPerson userId={asUserId}>{firm.firm_type === "recruiter" && sideLabel(location.pathname)
                          ? <RecruiterSideScope label={sideLabel(location.pathname)!}><Outlet key={firm.id} /></RecruiterSideScope>
                          : <Outlet key={firm.id} />}</AsPerson></PageErrorBoundary>}
                    </FirmSessionContext.Provider></QueryClientProvider>
                  : (!isAdmin && me === null) ? null
                  : <NotInPackage pkg={pkgLabel(firm.service_package)} position={position} salesOnly={!!moduleForPath(location.pathname, firmType)?.salesOnly} onHome={() => navigate(positionHome(position))} />
              )}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function NotInPackage({ pkg, position, salesOnly, onHome }: { pkg: string; position: string | null; salesOnly?: boolean; onHome: () => void }) {
  // Dec 22 2026: My Work pages are for salespeople, not a package upgrade.
  if (salesOnly && !position) return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border border-white/10 p-6 text-center" style={{ background: "hsla(218,42%,10%,.75)" }}>
      <p className="text-lg font-semibold text-white">A salesperson's page</p>
      <p className="mt-2 text-sm text-white/55">My Work opens for salespeople, or anyone with "Also works own leads" on in Team & Access. Use View as to preview it.</p>
      <button onClick={onHome} className="mt-4 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>Back to dashboard</button>
    </div>
  );
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border border-white/10 p-6 text-center" style={{ background: "hsla(218,42%,10%,.75)" }}>
      <p className="text-lg font-semibold text-white">{position ? "Not open to this position" : "Not in your package"}</p>
      <p className="mt-2 text-sm text-white/55">{position === "No position yet" ? "Your account doesn't have a position yet. Ask your firm's owner or your NewLight contact." : position ? `${positionName(position, getAccountScope()?.firmType)} can't open this page. Change it in Team & Access.` : `This module isn't part of ${pkg || "your package"}. Talk to your NewLight contact to add it.`}</p>
      <button onClick={onHome} className="mt-4 rounded-lg px-3 py-2 text-xs font-semibold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>Back to dashboard</button>
    </div>
  );
}

/** Dec 30 2026: while an admin views as a person, firm pages see that person as "the user" (their own rows load). */
function AsPerson({ userId, children }: { userId: string | null; children: ReactNode }) {
  const ws = useWorkspace();
  const value = useMemo(() => (userId && ws.user ? { ...ws, user: { ...ws.user, id: userId } } : ws), [ws, userId]);
  if (!userId) return <>{children}</>;
  return <WorkspaceContext.Provider value={value as any}>{children}</WorkspaceContext.Provider>;
}
