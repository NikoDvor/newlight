import { useCallback, useEffect, useRef, useState } from "react";
import { Upload, FileText, Lock, Download, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./firmCtx";
import { PageHeader, card, db, Empty, NotReady, useFirmData } from "./firmUi";
import { FeeAgreementPanel } from "@/components/firm/FeeAgreementPanel";

// Dec 30 2026 (Niko): recruiters see recruiting names for the same stored keys.
const REC_LABEL: Record<string, string> = { agreement: "Fee agreements", statement: "Offer letters", policy: "Resumes", planning: "Consent to share", id_verification: "ID verification", compliance: "Compliance", other: "Other" };
const catsFor = (firmType?: string | null) => (firmType === "recruiter" ? CATEGORIES.map((c) => ({ ...c, l: REC_LABEL[c.k] || c.l })) : CATEGORIES);
const CATEGORIES = [
  { k: "agreement", l: "Agreements" }, { k: "statement", l: "Statements" }, { k: "policy", l: "Policies" },
  { k: "planning", l: "Planning" }, { k: "id_verification", l: "ID verification" }, { k: "compliance", l: "Compliance" }, { k: "other", l: "Other" },
];
interface VaultItem { id: string; household_id: string | null; title: string; category: string; storage_path: string; size_bytes: number | null; legal_hold: boolean; created_at: string }

export function VaultList({ householdId }: { householdId?: string }) {
  const { firm } = useFirm();
  const { user } = useWorkspace();
  const [items, setItems] = useState<VaultItem[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [cat, setCat] = useState("other");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    let q = db.from("firm_vault_items").select("*").eq("client_id", firm.id).order("created_at", { ascending: false });
    if (householdId) q = q.eq("household_id", householdId);
    const { data, error } = await q;
    if (error && /does not exist|schema cache/i.test(error.message)) setMissing(true);
    setItems(data || []);
  }, [firm.id, householdId]);
  useEffect(() => { load(); }, [load]);

  const upload = async (f: File) => {
    setBusy(true);
    const path = `${firm.id}/${householdId || "firm"}/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
    const up = await db.storage.from("firm-vault").upload(path, f);
    if (up.error) { setBusy(false); return toast.error(up.error.message); }
    const { error } = await db.from("firm_vault_items").insert({
      client_id: firm.id, household_id: householdId || null, title: f.name, category: cat, storage_path: path,
      mime_type: f.type || null, size_bytes: f.size, uploaded_by: user?.id,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Uploaded"); load();
  };
  const open = async (it: VaultItem) => {
    const { data, error } = await db.storage.from("firm-vault").createSignedUrl(it.storage_path, 60);
    if (error) return toast.error(error.message);
    window.open(data.signedUrl, "_blank", "noopener");
  };
  const hold = async (it: VaultItem) => {
    const { error } = await db.from("firm_vault_items").update({ legal_hold: !it.legal_hold }).eq("id", it.id);
    if (error) toast.error(error.message); else load();
  };
  const remove = async (it: VaultItem) => {
    if (!confirm(`Delete "${it.title}"? This can't be undone.`)) return;
    const { error } = await db.from("firm_vault_items").delete().eq("id", it.id);
    if (error) return toast.error(error.message);
    await db.storage.from("firm-vault").remove([it.storage_path]);
    load();
  };

  if (missing) return <NotReady />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2 text-xs text-white">
          {catsFor((firm as any)?.firm_type).map((c) => <option key={c.k} value={c.k} className="bg-[hsl(220,35%,12%)]">{c.l}</option>)}
        </select>
        <input ref={file} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        <Button size="sm" disabled={busy} onClick={() => file.current?.click()} className="bg-[hsl(211,96%,55%)]"><Upload className="h-3.5 w-3.5 mr-1" /> {busy ? "Uploading…" : "Upload document"}</Button>
      </div>
      {items === null ? <p className="text-sm text-white/40">Loading…</p> : items.length === 0 ? <p className="text-sm text-white/45">No documents yet.</p> : (
        <div className={`${card} divide-y divide-white/5`}>
          {items.map((it) => (
            <div key={it.id} className="flex items-center gap-3 px-4 py-2.5">
              <FileText className="h-4 w-4 text-white/40 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-white truncate">{it.title}</p>
                <p className="text-[11px] text-white/45">{catsFor((firm as any)?.firm_type).find((c) => c.k === it.category)?.l} · {it.created_at.slice(0, 10)}{it.size_bytes ? ` · ${Math.ceil(it.size_bytes / 1024)} KB` : ""}</p>
              </div>
              <button title={it.legal_hold ? "Release hold" : "Put on legal hold"} onClick={() => hold(it)} className={it.legal_hold ? "text-amber-300" : "text-white/30 hover:text-white"}><Lock className="h-4 w-4" /></button>
              <button title="Open" onClick={() => open(it)} className="text-white/40 hover:text-white"><Download className="h-4 w-4" /></button>
              {!it.legal_hold && <button title="Delete" onClick={() => remove(it)} className="text-white/30 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function FirmVault() {
  const { firm, words } = useFirm();
  const d = useFirmData(firm.id);
  if (d.missing) return <><PageHeader title="Client Vault" /><NotReady /></>;
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Client Vault" sub={`Private documents for your firm. Files for one ${words.client.toLowerCase()} also live on their profile.`} />
      <div className="mb-3 flex items-center gap-2 text-[11px] text-white/45"><Lock className="h-3.5 w-3.5" /> Private storage. Files on legal hold can't be deleted.</div>
      {/* Dec 31 2026 (Niko): agreements sent for e-signature and wires, for every client (recruiters). */}
      {firm.firm_type === "recruiter" && <div className={`mb-4 p-4 ${card}`}><FeeAgreementPanel /></div>}
      <VaultList />
      {d.households.length === 0 && <div className="mt-6"><Empty title={`No ${words.clients.toLowerCase()} yet`} body="Documents for a specific client are uploaded from their profile." /></div>}
    </div>
  );
}
