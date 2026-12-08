import { useEffect, useState } from "react";
import { Archive, RotateCcw, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { NEWLIGHT_INTERNAL_CLIENT_ID } from "@/lib/newlightInternal";

interface ArchivedClient {
  id: string;
  business_name: string;
  updated_at: string;
}

/** Small "Archive" button that opens a vault of archived sub-accounts. Nothing here deletes data. */
export function ArchiveVault({ onRestored }: { onRestored?: () => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ArchivedClient[]>([]);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("clients")
      .select("id, business_name, updated_at")
      .eq("status", "archived")
      .order("updated_at", { ascending: false });
    setItems((data as ArchivedClient[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { if (open) load(); }, [open]);

  const restore = async (c: ArchivedClient) => {
    if (!window.confirm(`Restore "${c.business_name}" to the active sub-account list?`)) return;
    setRestoring(c.id);
    const { error } = await supabase.from("clients").update({ status: "active" }).eq("id", c.id);
    if (!error) {
      await supabase.from("audit_logs").insert({
        action: "client_restored",
        client_id: c.id,
        module: "clients",
        metadata: { from: "archive_vault" },
      });
    }
    setRestoring(null);
    if (error) return toast.error(error.message);
    toast.success(`${c.business_name} restored`);
    load();
    onRestored?.();
  };

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setOpen(true)}
        className="h-7 px-2 text-xs text-white/40 hover:text-white hover:bg-white/10"
        title="Archived sub-accounts"
      >
        <Archive className="h-3.5 w-3.5 mr-1" /> Archive{items.length ? ` (${items.length})` : ""}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md" style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white"><Archive className="h-4 w-4" /> Archive vault</DialogTitle>
            <DialogDescription className="text-white/50">
              Archived sub-accounts are hidden from the switcher and client lists. Their data is kept. Restore puts one back.
            </DialogDescription>
          </DialogHeader>
          {loading ? (
            <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>
          ) : items.length === 0 ? (
            <p className="text-sm text-white/40 py-4 text-center">No archived sub-accounts.</p>
          ) : (
            <ul className="divide-y divide-white/5">
              {items.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm text-white truncate">{c.business_name}</p>
                    <p className="text-xs text-white/40">
                      {c.id === NEWLIGHT_INTERNAL_CLIENT_ID ? "Old NewLight system — now runs in admin. " : ""}
                      Archived {new Date(c.updated_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={restoring === c.id}
                    onClick={() => restore(c)}
                    className="h-7 border-white/10 text-white/70 hover:bg-white/10 shrink-0"
                  >
                    {restoring === c.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><RotateCcw className="h-3 w-3 mr-1" /> Restore</>}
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
