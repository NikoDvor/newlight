import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Users, Search, Loader2, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { loadClientTiers, PROSPECT_STAGE_LABEL, type TierClient } from "@/lib/clientTiers";

/**
 * Small "Prospects" button → searchable vault of sub-accounts that aren't live yet
 * (mostly auto-created at the Form 1 booking). Live clients are in the workspace switcher.
 */
export function ProspectVault() {
  const { setViewMode, setActiveClientId } = useWorkspace();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TierClient[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");

  const load = async () => {
    setLoading(true);
    const { prospects } = await loadClientTiers();
    setItems(prospects);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);
  useEffect(() => { if (open) load(); }, [open]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? items.filter((c) => c.business_name.toLowerCase().includes(s)) : items;
  }, [items, q]);

  const openWorkspace = (c: TierClient) => {
    setViewMode("workspace");
    setActiveClientId(c.id);
    setOpen(false);
    navigate("/dashboard");
  };

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setOpen(true)}
        className="h-7 px-2 text-xs text-white/40 hover:text-white hover:bg-white/10"
        title="Prospect sub-accounts (not live yet)"
      >
        <Users className="h-3.5 w-3.5 mr-1" /> Prospects{items.length ? ` (${items.length})` : ""}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md" style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white"><Users className="h-4 w-4" /> Prospects</DialogTitle>
            <DialogDescription className="text-white/50">
              Sub-accounts created at the Form 1 booking that aren't live yet. They move to the client switcher once paid, signed and activated.
            </DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search prospects…"
              className="w-full h-8 pl-8 pr-2 rounded-md bg-white/[0.05] border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[hsl(211,96%,60%)]/50"
            />
          </div>
          {loading ? (
            <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>
          ) : shown.length === 0 ? (
            <p className="text-sm text-white/40 py-4 text-center">{q ? "No match." : "No prospects."}</p>
          ) : (
            <ul className="divide-y divide-white/5 max-h-[50vh] overflow-y-auto">
              {shown.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm text-white truncate">{c.business_name}</p>
                    <p className="text-xs text-white/40">{PROSPECT_STAGE_LABEL[c.stage]} · created {new Date(c.created_at).toLocaleDateString()}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openWorkspace(c)}
                    className="h-7 border-white/10 text-white/70 hover:bg-white/10 shrink-0">
                    Open <ArrowUpRight className="h-3 w-3 ml-1" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
