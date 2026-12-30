// A recruiter's own paperwork (Dec 30 2026, Niko): his fee agreement templates (retained, contingent) and his wire
// instructions sheet, uploaded once in Activation Meeting (4) and kept in the firm's Documents (firm_vault_items,
// bucket firm-vault). Shown again in Step & records so he can send them before marking a hiring firm won.
// Bank details are only ever an uploaded sheet from his bank — nobody types account numbers into the app.
import { useCallback, useEffect, useState } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;
export const PAPERWORK = [
  { k: "retained", title: "Fee agreement template · Retained", category: "agreement", hint: "Your retained-search agreement (PDF or Word)." },
  { k: "contingent", title: "Fee agreement template · Contingent", category: "agreement", hint: "Your contingent-search agreement." },
  { k: "wire", title: "Wire instructions", category: "other", hint: "The instruction sheet from your bank (PDF). Don't type account numbers anywhere." },
] as const;
interface Item { id: string; title: string; storage_path: string; created_at: string }

export function RecruiterPaperwork({ clientId, editable, dark = true }: { clientId: string; editable?: boolean; dark?: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data } = await db.from("firm_vault_items").select("id, title, storage_path, created_at").eq("client_id", clientId)
      .in("title", PAPERWORK.map((p) => p.title)).order("created_at", { ascending: false });
    setItems((data || []) as Item[]);
  }, [clientId]);
  useEffect(() => { if (clientId) load(); }, [clientId, load]);

  const upload = async (p: (typeof PAPERWORK)[number], f: File) => {
    setBusy(p.k);
    const ext = (f.name.split(".").pop() || "pdf").replace(/[^\w]/g, "");
    const path = `${clientId}/firm/paperwork-${p.k}-${Date.now()}.${ext}`;
    const up = await db.storage.from("firm-vault").upload(path, f);
    if (up.error) { setBusy(null); return toast.error(up.error.message); }
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("firm_vault_items").insert({ client_id: clientId, title: p.title, category: p.category, storage_path: path, mime_type: f.type || null, size_bytes: f.size, uploaded_by: u.user?.id || null });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(`${p.title} saved`); load();
  };
  const open = async (it: Item) => {
    const { data, error } = await db.storage.from("firm-vault").createSignedUrl(it.storage_path, 120);
    if (error || !data?.signedUrl) return toast.error(error?.message || "Couldn't open it");
    window.open(data.signedUrl, "_blank", "noopener");
  };
  const muted = dark ? "text-white/55" : "text-muted-foreground";
  return (
    <div className="space-y-2">
      {PAPERWORK.map((p) => {
        const it = items.find((x) => x.title === p.title);
        return (
          <div key={p.k} className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 ${dark ? "border-white/10 bg-white/[0.02]" : ""}`}>
            <div className="min-w-0 flex-1">
              <p className={`text-[13px] font-medium ${dark ? "text-white" : ""}`}>{p.title}</p>
              <p className={`text-[11px] ${muted}`}>{it ? `Saved ${new Date(it.created_at).toLocaleDateString()}` : p.hint}</p>
            </div>
            {it && <button type="button" onClick={() => open(it)} className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] ${dark ? "border-white/15 text-white/85" : ""}`}><Download className="h-3 w-3" />Open</button>}
            {editable && (
              <label className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] ${dark ? "border-white/15 text-white/85" : ""}`}>
                <Upload className="h-3 w-3" />{busy === p.k ? "Uploading…" : it ? "Replace" : "Upload"}
                <input type="file" className="hidden" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(p, f); e.currentTarget.value = ""; }} />
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
}
