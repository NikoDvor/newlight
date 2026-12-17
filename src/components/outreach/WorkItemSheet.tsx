// One piece of service work, opened from an Outreach board, a client's service view or the AI Growth Advisor.
// Edit it, send it to the client for approval, mark it done (monthly work comes back next month), reopen or delete.
import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, RotateCcw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { supabase } from "@/integrations/supabase/client";
import { canFinish, moduleStages, moduleTitle, STATUS_LABEL, type ItemStatus, type WorkItem } from "@/lib/serviceOps";
import { deleteItem, finishItem, reopenItem, saveItem, sendForApproval } from "@/lib/serviceData";

const field = "w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-white/30 outline-none focus:border-white/25";

export default function WorkItemSheet({ item, clientName, open, onClose, onChanged }: {
  item: (Partial<WorkItem> & { client_id: string; module: string }) | null; clientName?: string; open: boolean; onClose: () => void; onChanged: () => void;
}) {
  const { user } = useWorkspace();
  const [d, setD] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [team, setTeam] = useState<{ id: string; name: string }[]>([]);
  // NewLight's service team (admins and operators) for "Assigned to".
  useEffect(() => {
    if (!open || team.length) return;
    (supabase as any).from("user_roles").select("user_id").in("role", ["admin", "operator", "service_poc", "marketing_staff"]).then(async ({ data }: any) => {
      const ids = [...new Set((data || []).map((r: any) => r.user_id))] as string[];
      if (!ids.length) return;
      const { data: ps } = await (supabase as any).from("employee_profiles").select("user_id, full_name").in("user_id", ids);
      setTeam(ids.map((id) => ({ id, name: (ps || []).find((p: any) => p.user_id === id)?.full_name || "Team member" })).sort((a, b) => a.name.localeCompare(b.name)));
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setD(item ? { status: "todo", stage: 0, needs_approval: false, client_visible: true, ...item } : null); }, [item]);
  if (!d) return null;
  const isNew = !d.id;
  const stages = moduleStages(d.module);
  const set = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));

  const run = async (fn: () => Promise<unknown>, done: string, close = true) => {
    setBusy(true);
    try { await fn(); toast.success(done); onChanged(); if (close) onClose(); }
    catch (e: any) { toast.error(e?.message || "Couldn't save"); }
    finally { setBusy(false); }
  };
  const payload = () => ({
    client_id: d.client_id, module: d.module, stage: Number(d.stage) || 0, title: String(d.title || "").trim(), details: d.details || null,
    status: d.status as ItemStatus, due_on: d.due_on || null, needs_approval: !!d.needs_approval, link_url: d.link_url || null,
    client_visible: d.client_visible !== false, recurrence: d.recurrence || null, assigned_to: d.assigned_to || null,
  });
  const save = () => {
    if (!String(d.title || "").trim()) { toast.error("Give it a title"); return; }
    run(() => saveItem(d.id || null, payload() as any, user?.id), isNew ? "Added" : "Saved");
  };
  const fin = canFinish(d as WorkItem);

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto border-white/10 bg-[hsl(218,40%,9%)] text-white sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-white">{isNew ? "Add work" : "Work"}</SheetTitle>
          <p className="text-xs text-white/50">{[clientName, moduleTitle(d.module)].filter(Boolean).join(" · ")}</p>
        </SheetHeader>

        {d.approval_status === "changes" && (
          <div className="mt-4 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-100"><b>The client asked for changes:</b> {d.approval_note}</div>
        )}
        {d.approval_status === "pending" && (
          <div className="mt-4 rounded-lg border border-sky-400/30 bg-sky-400/10 p-3 text-xs text-sky-100">Waiting on the client's approval since {d.sent_for_approval_at ? new Date(d.sent_for_approval_at).toLocaleDateString() : "—"}. They approve it in their account under Outreach.</div>
        )}
        {d.approval_status === "approved" && (
          <div className="mt-4 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3 text-xs text-emerald-100">Approved by the client{d.approved_at ? ` on ${new Date(d.approved_at).toLocaleDateString()}` : ""}.</div>
        )}

        <div className="mt-4 space-y-3">
          <label className="block"><span className="mb-1 block text-[11px] text-white/50">What</span>
            <input className={field} value={d.title || ""} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Ad copy for the March campaign" /></label>
          <label className="block"><span className="mb-1 block text-[11px] text-white/50">Details</span>
            <textarea rows={4} className={field} value={d.details || ""} onChange={(e) => set("details", e.target.value)} placeholder="What's in it, what the client should look at" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1 block text-[11px] text-white/50">Stage</span>
              <select className={field} value={d.stage} onChange={(e) => set("stage", Number(e.target.value))}>
                {stages.map((s, i) => <option key={s} value={i} className="bg-[hsl(218,40%,12%)]">{i + 1}. {s}</option>)}
              </select></label>
            <label className="block"><span className="mb-1 block text-[11px] text-white/50">Due</span>
              <input type="date" className={field} value={d.due_on || ""} onChange={(e) => set("due_on", e.target.value)} /></label>
            <label className="block"><span className="mb-1 block text-[11px] text-white/50">Assigned to</span>
              <select className={field} value={d.assigned_to || ""} onChange={(e) => set("assigned_to", e.target.value || null)}>
                <option value="" className="bg-[hsl(218,40%,12%)]">Unassigned</option>
                {team.map((t) => <option key={t.id} value={t.id} className="bg-[hsl(218,40%,12%)]">{t.name}{t.id === user?.id ? " (me)" : ""}</option>)}
              </select></label>
            <label className="block"><span className="mb-1 block text-[11px] text-white/50">Status</span>
              <select className={field} value={d.status} onChange={(e) => set("status", e.target.value)}>
                {(["todo", "doing", "waiting_client"] as ItemStatus[]).concat(d.status === "done" ? ["done"] : []).map((s) => <option key={s} value={s} className="bg-[hsl(218,40%,12%)]">{STATUS_LABEL[s]}</option>)}
              </select></label>
            <label className="block"><span className="mb-1 block text-[11px] text-white/50">Repeats</span>
              <select className={field} value={d.recurrence || ""} onChange={(e) => set("recurrence", e.target.value || null)}>
                <option value="" className="bg-[hsl(218,40%,12%)]">Once</option><option value="monthly" className="bg-[hsl(218,40%,12%)]">Every month</option>
              </select></label>
          </div>
          <label className="block"><span className="mb-1 block text-[11px] text-white/50">Link (draft, doc, ad preview)</span>
            <div className="flex gap-2"><input className={field} value={d.link_url || ""} onChange={(e) => set("link_url", e.target.value)} placeholder="https://" />
              {d.link_url && <a href={d.link_url} target="_blank" rel="noreferrer" className="grid place-items-center rounded-lg border border-white/10 px-2.5 text-white/60 hover:text-white"><ExternalLink className="h-4 w-4" /></a>}</div></label>
          <label className="flex items-center gap-2 text-sm text-white/75"><input type="checkbox" checked={!!d.needs_approval} onChange={(e) => set("needs_approval", e.target.checked)} /> Needs the client's approval (compliance)</label>
          <label className="flex items-center gap-2 text-sm text-white/75"><input type="checkbox" checked={d.client_visible !== false} onChange={(e) => set("client_visible", e.target.checked)} /> The client can see it in their account</label>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button disabled={busy} onClick={save} className="rounded-lg bg-[hsl(211,96%,55%)] px-3 py-2 text-xs font-semibold text-white hover:bg-[hsl(211,96%,48%)] disabled:opacity-50">{isNew ? "Add" : "Save"}</button>
          {!isNew && d.status !== "done" && d.needs_approval && d.approval_status !== "pending" && d.approval_status !== "approved" && (
            <button disabled={busy} onClick={() => run(async () => { await saveItem(d.id, payload() as any); await sendForApproval(d as WorkItem); }, "Sent to the client for approval")}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 px-3 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-400/10 disabled:opacity-50"><Send className="h-3.5 w-3.5" />{d.approval_status === "changes" ? "Send again" : "Send for approval"}</button>
          )}
          {!isNew && d.status !== "done" && (
            <button disabled={busy || !fin.ok} title={fin.why} onClick={() => run(async () => { await saveItem(d.id, payload() as any); const n = await finishItem(d as WorkItem, user?.id); if (n) toast(`Next one due ${n.due_on}`); }, "Done")}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"><CheckCircle2 className="h-3.5 w-3.5" />Mark done</button>
          )}
          {!isNew && d.status === "done" && (
            <button disabled={busy} onClick={() => run(() => reopenItem(d as WorkItem), "Reopened")} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/5"><RotateCcw className="h-3.5 w-3.5" />Reopen</button>
          )}
          {!isNew && (
            <button disabled={busy} onClick={() => { if (window.confirm("Delete this piece of work?")) run(() => deleteItem(d.id), "Deleted"); }} className="ml-auto rounded-lg p-2 text-white/35 hover:bg-red-500/10 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
          )}
        </div>
        {!fin.ok && !isNew && d.status !== "done" && <p className="mt-2 text-[11px] text-white/45">{fin.why}</p>}
      </SheetContent>
    </Sheet>
  );
}
