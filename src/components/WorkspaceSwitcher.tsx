import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useNavigate, useLocation } from "react-router-dom";
import { Shield, Building2, ChevronDown, Search } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel
} from "@/components/ui/dropdown-menu";
import { useEffect, useMemo, useState } from "react";
import { loadClientTiers } from "@/lib/clientTiers";

interface ClientItem {
  id: string;
  business_name: string;
  workspace_slug: string;
  status: string;
  firm?: boolean;
}

export function WorkspaceSwitcher() {
  const { viewMode, setViewMode, activeClientId, setActiveClientId, activeClientName } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    // Only live clients (paid + signed on Pay & Sign, activated on Activation Meeting (4)) and the demo account. Firm accounts first.
    // Prospects created at the Discovery Meeting (1) booking live in Admin → Clients → Prospects.
    loadClientTiers().then(({ live }) => setClients([...live.filter((c) => c.firm), ...live.filter((c) => !c.firm)]));
  }, []);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => c.business_name.toLowerCase().includes(q));
  }, [clients, search]);

  const isAdminView = location.pathname.startsWith("/admin");

  const handleAdminSwitch = () => {
    setViewMode("admin");
    setActiveClientId(null);
    navigate("/admin");
  };

  const handleClientSwitch = (client: ClientItem) => {
    // Activation Meeting (4) firm accounts open in the firm app.
    if (client.firm) {
      try { sessionStorage.setItem("nl-firm-last", client.id); } catch { /* storage off */ }
      navigate("/firm");
      return;
    }
    setViewMode("workspace");
    setActiveClientId(client.id);
    navigate("/dashboard");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-all duration-200 hover:bg-white/10" style={{
          background: "hsla(211,96%,60%,.12)",
          border: "1px solid hsla(211,96%,60%,.15)"
        }}>
          {isAdminView ? (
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
        <DropdownMenuLabel className="text-white/40 text-[10px] uppercase tracking-wider">Client Workspaces</DropdownMenuLabel>
        <div className="px-2 pb-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/30" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search clients..."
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
            <DropdownMenuItem disabled className="text-white/30 text-xs">No clients found</DropdownMenuItem>
          )}
          {filteredClients.map((c) => (
            <DropdownMenuItem
              key={c.id}
              onClick={() => handleClientSwitch(c)}
              className={`gap-2 cursor-pointer text-white/80 hover:text-white hover:bg-white/10 focus:bg-white/10 focus:text-white ${activeClientId === c.id && !isAdminView ? "bg-[hsla(211,96%,60%,.12)]" : ""}`}
            >
              <Building2 className="h-3.5 w-3.5 text-[hsl(var(--nl-sky))]" />
              <span className="truncate">{c.business_name}</span>
              <span className={`ml-auto text-[10px] px-1.5 py-0.5 rounded-full ${
                c.firm ? "bg-emerald-400/15 text-emerald-300" : c.status === "active" ? "bg-[hsla(197,92%,68%,.15)] text-[hsl(var(--nl-sky))]" : "bg-white/5 text-white/30"
              }`}>{c.firm ? "firm" : c.status}</span>
            </DropdownMenuItem>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
