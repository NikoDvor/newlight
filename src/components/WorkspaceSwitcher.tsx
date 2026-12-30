import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useNavigate, useLocation } from "react-router-dom";
import { Shield, Building2, ChevronDown, ChevronRight, Search, FlaskConical } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel
} from "@/components/ui/dropdown-menu";
import { useEffect, useMemo, useState } from "react";
import { loadClientTiers } from "@/lib/clientTiers";
import { supabase } from "@/integrations/supabase/client";
import { DEMO_TYPES, pickDemos, demoLabel, demoSeats } from "@/lib/demoAccounts";
import { setViewAs, viewAsParts, setViewPerson, SELLS_SUFFIX } from "@/lib/firmViewAs";
import { positionHome } from "@/lib/firmModules";
import { STAFF_VIEWS, setStaffPreview, getStaffPreview } from "@/lib/staffPreview";
import { UserCircle } from "lucide-react";
import { NEWLIGHT_DEMO_CLIENT_IDS } from "@/lib/newlightInternal";

interface ClientItem {
  id: string;
  business_name: string;
  workspace_slug: string;
  status: string;
  firm?: boolean;
  firm_type?: string | null;
  stage?: string;
}

export function WorkspaceSwitcher() {
  const { viewMode, setViewMode, activeClientId, setActiveClientId, activeClientName } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [search, setSearch] = useState("");
  // Dec 23 2026 (Niko): one Enterprise demo per sub-account type, listed under the live clients.
  const [demos, setDemos] = useState<(ClientItem & { firm_type: string })[]>([]);
  // Dec 29 2026 (Niko): Client Workspaces lists won clients only; every demo and the staff views sit in their own dropdowns.
  const [otherDemos, setOtherDemos] = useState<(ClientItem & { firm_type: string; service_package?: string })[]>([]);
  const [ours, setOurs] = useState<ClientItem[]>([]);
  const [demosOpen, setDemosOpen] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);

  // Dec 30 2026 (Niko): reload every time the switcher opens, so a firm activated in this session shows at once.
  const load = () => {
    // Only live clients (paid + signed on Pay & Sign, activated on Activation Meeting (4)) and the demo account. Firm accounts first.
    // Prospects created at the Discovery Meeting (1) booking live in Admin → Clients → Prospects.
    loadClientTiers().then(({ live }) => {
      const won = live.filter((c: any) => c.stage === "live" && !NEWLIGHT_DEMO_CLIENT_IDS.includes(c.id));
      setClients([...won.filter((c) => c.firm), ...won.filter((c) => !c.firm)]);
      setOurs(live.filter((c) => NEWLIGHT_DEMO_CLIENT_IDS.includes(c.id)));
    });
    (supabase as any).from("clients").select("id, business_name, workspace_slug, status, firm_type, sales_demo, service_package, onboarding_stage")
      .eq("is_demo", true).in("firm_type", DEMO_TYPES.map((d) => d.type))
      .then(({ data }: any) => {
        const rows = (data || []) as (ClientItem & { firm_type: string; sales_demo?: boolean; service_package?: string; onboarding_stage?: string })[];
        const picked = pickDemos(rows.filter((r) => r.service_package === "enterprise"));
        setDemos(picked);
        const ids = new Set(picked.map((d) => d.id));
        setOtherDemos(rows.filter((r) => !ids.has(r.id) && r.onboarding_stage !== "prospect_demo")
          .sort((a, b) => a.business_name.localeCompare(b.business_name)));
      });
  };
  useEffect(() => { load(); }, []);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    const ids = new Set(demos.map((d) => d.id));
    const list = clients.filter((c) => !ids.has(c.id));
    if (!q) return list;
    return list.filter((c) => c.business_name.toLowerCase().includes(q));
  }, [clients, demos, search]);
  const filteredDemos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? demos.filter((d) => `${d.business_name} ${demoLabel(d.firm_type)}`.toLowerCase().includes(q)) : demos;
  }, [demos, search]);
  const filteredOther = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? otherDemos.filter((d) => `${d.business_name} ${demoLabel(d.firm_type)}`.toLowerCase().includes(q)) : otherDemos;
  }, [otherDemos, search]);
  const showDemos = demosOpen || !!search.trim();

  const isAdminView = location.pathname.startsWith("/admin");
  const preview = location.pathname.startsWith("/employee") ? getStaffPreview() : null;
  const openStaffView = (key: string, home: string) => { setStaffPreview(key); setViewMode("admin"); setActiveClientId(null); navigate(home); };

  const handleAdminSwitch = () => {
    setStaffPreview(null);
    setViewMode("admin");
    setActiveClientId(null);
    navigate("/admin");
  };

  // Demos open as the owner (everything) or straight into a seat (salesperson / broker) via the firm's View as.
  const openDemo = (d: ClientItem, position: string | null) => {
    try { sessionStorage.setItem("nl-firm-last", d.id); } catch { /* storage off */ }
    setViewPerson(null);
    setViewAs(position);
    const vp = viewAsParts(position);
    navigate(vp.sells ? "/firm" : positionHome(vp.position));
  };

  const handleClientSwitch = (client: ClientItem) => {
    // Activation Meeting (4) firm accounts open in the firm app. Dec 30 2026 (Niko): a won firm opens exactly as its
    // owner sees it (recruiters: Owner who works his own leads), never with a View as left over from a demo.
    if (client.firm) {
      // Dec 30 2026 (Niko): a live firm whose owner has a login opens AS that owner (their own leads, calendar and
      // numbers), look-only; nothing is saved and it doesn't show on their side. Otherwise the generic owner seat.
      const fallback = () => openDemo(client, client.firm_type ? demoSeats(client.firm_type).find((x) => x.label === "Owner")?.position ?? null : null);
      if (client.stage !== "live") { fallback(); return; }
      (supabase as any).from("firm_team_members").select("user_id, full_name, email, position, sells, status, created_at")
        .eq("client_id", client.id).not("user_id", "is", null).order("created_at")
        .then(({ data }: any) => {
          const rows = ((data || []) as any[]).filter((m) => m.status !== "removed");
          const owner = rows.find((m) => /owner|principal|founder/i.test(String(m.position))) || null;
          if (!owner) { fallback(); return; }
          try { sessionStorage.setItem("nl-firm-last", client.id); } catch { /* storage off */ }
          setViewPerson({ user_id: owner.user_id, name: owner.full_name || owner.email, position: owner.position, sells: !!owner.sells, client_id: client.id });
          setViewAs(owner.position + (owner.sells ? SELLS_SUFFIX : ""));
          navigate("/firm");
        }, fallback);
      return;
    }
    setViewMode("workspace");
    setActiveClientId(client.id);
    navigate("/dashboard");
  };

  return (
    <DropdownMenu onOpenChange={(open) => { if (open) load(); }}>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-all duration-200 hover:bg-white/10" style={{
          background: "hsla(211,96%,60%,.12)",
          border: "1px solid hsla(211,96%,60%,.15)"
        }}>
          {preview ? (
            <>
              <UserCircle className="h-3.5 w-3.5 text-[hsl(var(--nl-sky))]" />
              <span className="text-white/80">{preview.label} view</span>
            </>
          ) : isAdminView ? (
            <>
              <Shield className="h-3.5 w-3.5 text-[hsl(var(--nl-neon))]" />
              <span className="text-white/80">Admin Portal</span>
            </>
          ) : (
            <>
              <Building2 className="h-3.5 w-3.5 text-[hsl(var(--nl-sky))]" />
              <span className="text-white/80 truncate max-w-[140px]">{activeClientName || "Workspace"}</span>
            </>
          )}
          <ChevronDown className="h-3 w-3 text-white/40" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56" style={{
        background: "hsl(218 35% 12%)",
        border: "1px solid hsla(211,96%,60%,.15)",
        color: "white"
      }}>
        <DropdownMenuLabel className="text-white/40 text-[10px] uppercase tracking-wider">Switch View</DropdownMenuLabel>
        <DropdownMenuItem
          onClick={handleAdminSwitch}
          className={`gap-2 cursor-pointer text-white/80 hover:text-white hover:bg-white/10 focus:bg-white/10 focus:text-white ${isAdminView ? "bg-[hsla(211,96%,60%,.12)]" : ""}`}
        >
          <Shield className="h-3.5 w-3.5 text-[hsl(var(--nl-neon))]" />
          Admin Portal
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-white/10" />
        <DropdownMenuLabel className="text-white/40 text-[10px] uppercase tracking-wider">Won clients</DropdownMenuLabel>
        <div className="px-2 pb-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/30" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search clients and demos..."
              className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-[hsla(211,96%,60%,.4)]"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
        <div
          className="overflow-y-auto -webkit-overflow-scrolling-touch"
          style={{ maxHeight: "min(60vh, 400px)" }}
        >
          {filteredClients.length === 0 && (
            <DropdownMenuItem disabled className="text-white/30 text-xs">{search.trim() ? "No won clients match" : "No won clients yet"}</DropdownMenuItem>
          )}
          {filteredClients.map((c) => (
            <div key={c.id}>
            <DropdownMenuItem
              onClick={() => handleClientSwitch(c)}
              className={`gap-2 cursor-pointer text-white/80 hover:text-white hover:bg-white/10 focus:bg-white/10 focus:text-white ${activeClientId === c.id && !isAdminView ? "bg-[hsla(211,96%,60%,.12)]" : ""}`}
            >
              <Building2 className="h-3.5 w-3.5 text-[hsl(var(--nl-sky))]" />
              <span className="truncate">{c.business_name}</span>
              <span className={`ml-auto text-[10px] px-1.5 py-0.5 rounded-full ${
                c.firm ? "bg-emerald-400/15 text-emerald-300" : c.status === "active" ? "bg-[hsla(197,92%,68%,.15)] text-[hsl(var(--nl-sky))]" : "bg-white/5 text-white/30"
              }`}>{c.firm ? "live" : c.status}</span>
            </DropdownMenuItem>
            {c.firm && c.firm_type && (
              <div className="flex flex-wrap gap-1 pb-1.5 pl-7">
                <span className="text-[10px] text-white/35 self-center">Open as</span>
                {demoSeats(c.firm_type).map((seat) => (
                  <DropdownMenuItem key={seat.position} onClick={() => openDemo(c, seat.position)}
                    className="cursor-pointer rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-white/75 hover:text-white focus:bg-white/10 focus:text-white">{seat.label}</DropdownMenuItem>
                ))}
              </div>
            )}
            </div>
          ))}
          {/* Dec 26 2026 (Niko): every NewLight staff member's default view, previewed without logging in as anyone. */}
          <DropdownMenuSeparator className="bg-white/10" />
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setStaffOpen((o) => !o); }}
            className="gap-2 cursor-pointer text-white/60 text-[10px] uppercase tracking-wider hover:bg-white/10 focus:bg-white/10 focus:text-white">
            {staffOpen || preview ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}Staff views
            <span className="ml-auto normal-case tracking-normal text-white/35">{STAFF_VIEWS.length}</span>
          </DropdownMenuItem>
          {(staffOpen || !!preview) && STAFF_VIEWS.map((v) => (
            <DropdownMenuItem key={v.key} onClick={() => openStaffView(v.key, v.home)}
              className={`gap-2 cursor-pointer text-white/80 hover:text-white hover:bg-white/10 focus:bg-white/10 focus:text-white ${preview?.key === v.key ? "bg-[hsla(211,96%,60%,.12)]" : ""}`}>
              <UserCircle className="h-3.5 w-3.5 text-[hsl(var(--nl-sky))]" />
              <span className="flex flex-col leading-tight"><span>{v.label}</span><span className="text-[10px] text-white/40">{v.note}</span></span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator className="bg-white/10" />
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setDemosOpen((o) => !o); }}
            className="gap-2 cursor-pointer text-white/60 text-[10px] uppercase tracking-wider hover:bg-white/10 focus:bg-white/10 focus:text-white">
            {showDemos ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}Demo accounts
            <span className="ml-auto normal-case tracking-normal text-white/35">{filteredDemos.length + filteredOther.length + ours.length}</span>
          </DropdownMenuItem>
          {showDemos && (
            <>
              {filteredDemos.length > 0 && <DropdownMenuLabel className="text-white/35 text-[10px] pl-3">Enterprise · one per type</DropdownMenuLabel>}
              {filteredDemos.map((d) => (
                <div key={d.id} className="px-1">
                  <DropdownMenuItem onClick={() => openDemo(d, null)}
                    className="gap-2 cursor-pointer text-white/80 hover:text-white hover:bg-white/10 focus:bg-white/10 focus:text-white">
                    <Building2 className="h-3.5 w-3.5 text-[hsl(var(--nl-sky))]" />
                    <span className="truncate">{d.business_name.replace(/\s*·.*$/, "")}</span>
                    <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300">{demoLabel(d.firm_type)}</span>
                  </DropdownMenuItem>
                  <div className="flex gap-1 pb-1.5 pl-7">
                    <span className="text-[10px] text-white/35 self-center">Open as</span>
                    {demoSeats(d.firm_type).map((seat) => (
                      <DropdownMenuItem key={seat.position} onClick={() => openDemo(d, seat.position)}
                        className="cursor-pointer rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-white/75 hover:text-white focus:bg-white/10 focus:text-white">{seat.label}</DropdownMenuItem>
                    ))}
                  </div>
                </div>
              ))}
              {filteredOther.length > 0 && <DropdownMenuLabel className="text-white/35 text-[10px] pl-3">Other packages</DropdownMenuLabel>}
              {filteredOther.map((d) => (
                <DropdownMenuItem key={d.id} onClick={() => openDemo(d, null)}
                  className="gap-2 cursor-pointer text-white/75 hover:text-white hover:bg-white/10 focus:bg-white/10 focus:text-white">
                  <FlaskConical className="h-3.5 w-3.5 text-white/40" />
                  <span className="truncate">{d.business_name}</span>
                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-white/5 text-white/45">{demoLabel(d.firm_type)}</span>
                </DropdownMenuItem>
              ))}
              {ours.map((c) => (
                <DropdownMenuItem key={c.id} onClick={() => handleClientSwitch(c)}
                  className="gap-2 cursor-pointer text-white/75 hover:text-white hover:bg-white/10 focus:bg-white/10 focus:text-white">
                  <Building2 className="h-3.5 w-3.5 text-[hsl(var(--nl-neon))]" />
                  <span className="truncate">{c.business_name}</span>
                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-white/5 text-white/45">ours</span>
                </DropdownMenuItem>
              ))}
            </>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
