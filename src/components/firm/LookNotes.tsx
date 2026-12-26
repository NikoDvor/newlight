// App look notes from Activation Meeting (4) (Dec 26 2026, Niko): what a firm wants changed in the app's look, which
// NewLight applies by hand (in Lovable or the code). Staff only. Inside a firm account: that firm's notes; on NewLight's
// own Branding page: every firm with notes still waiting. "Mark done" sets firm4.look_notes_done on the Form 4 draft.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Paintbrush } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getAccountScope } from "@/lib/accountScope";

const db = supabase as any;
type Row = { id: string; client_id: string; name: string; notes: string; done: boolean; form_data: any };

export function LookNotes() {
  const { isAdmin } = useWorkspace();
  const scope = getAccountScope();
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    let q = db.from("activation_drafts").select("id, client_id, form_data").eq("draft_name", "firm-form-4");
    if (scope) q = q.eq("client_id", scope.clientId);
    q.then(async ({ data }: any) => {
      const list = (data || []).filter((d: any) => String(d.form_data?.firm4?.look_notes || "").trim());
      const ids = [...new Set(list.map((d: any) => d.client_id))];
      const { data: cs } = ids.length ? await db.from("clients").select("id, business_name, is_demo").in("id", ids) : { data: [] };
      const C = new Map((cs || []).map((c: any) => [c.id, c]));
      setRows(list.map((d: any) => ({ id: d.id, client_id: d.client_id, name: (C.get(d.client_id) as any)?.business_name || d.form_data?.firm4?.business_name || "Firm",
        notes: String(d.form_data.firm4.look_notes).trim(), done: !!d.form_data.firm4.look_notes_done, form_data: d.form_data }))
        .filter((r: Row) => scope || !r.done));
    });
  }, [isAdmin, scope?.clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!isAdmin || !rows || !rows.length) return null;
  const mark = async (r: Row, done: boolean) => {
    const form_data = { ...r.form_data, firm4: { ...r.form_data.firm4, look_notes_done: done } };
    const { error } = await db.from("activation_drafts").update({ form_data }).eq("id", r.id);
    if (error) return toast.error(error.message);
    setRows((x) => (x || []).map((y) => (y.id === r.id ? { ...y, done, form_data } : y)).filter((y) => scope || !y.done));
    toast.success(done ? "Marked done" : "Reopened");
  };
  return (
    <div className="space-y-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.04] p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-white"><Paintbrush className="h-4 w-4 text-amber-300" /> App look notes {scope ? "" : "waiting"} <span className="text-[11px] font-normal text-white/45">(from Activation Meeting (4) · staff only)</span></p>
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
          {!scope && <p className="mb-1 text-xs font-semibold text-white/85">{r.name}</p>}
          <p className="whitespace-pre-wrap text-xs text-white/75">{r.notes}</p>
          <div className="mt-2 flex items-center gap-3 text-[11px]">
            {r.done ? <span className="flex items-center gap-1 text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Done</span>
              : <button onClick={() => mark(r, true)} className="rounded-md bg-emerald-500/20 px-2 py-1 text-emerald-200 hover:bg-emerald-500/30">Mark done</button>}
            {r.done && <button onClick={() => mark(r, false)} className="text-white/45 underline">Reopen</button>}
            <Link to={`/admin/firm-activation/${r.client_id}`} className="text-white/45 underline">Open Form 4</Link>
          </div>
        </div>
      ))}
    </div>
  );
}
