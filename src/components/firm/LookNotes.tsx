// Branding requests waiting for NewLight (Dec 26 2026, Niko; typed Dec 28 2026). Two sources:
//  - Activation Meeting (4): the firm4 draft's landing_notes / look_notes / other_brand_notes ("Mark done" sets
//    firm4.look_notes_done);
//  - Settings → Branding "Request a change": support_requests rows tagged "[Brand request · <type>]" ("Mark done"
//    closes the request).
// Staff only. Inside a firm account: that firm's; on NewLight's own Branding page / AI Growth Advisor: every firm's
// still waiting. Rules in src/lib/brandRequests.ts.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Paintbrush } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { getAccountScope } from "@/lib/accountScope";
import { BRAND_REQUEST_PREFIX, form4BrandNotes, parseBrandRequest } from "@/lib/brandRequests";

const db = supabase as any;
type Row = { key: string; source: "form4" | "request"; id: string; client_id: string; name: string; items: { label: string; text: string }[]; done: boolean; when: string | null; who: string | null; form_data?: any };

export function LookNotes() {
  const { isAdmin } = useWorkspace();
  const scope = getAccountScope();
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    let q = db.from("activation_drafts").select("id, client_id, form_data, updated_at").eq("draft_name", "firm-form-4");
    let r = db.from("support_requests").select("id, client_id, name, email, message, status, created_at").like("message", `${BRAND_REQUEST_PREFIX}%`).order("created_at", { ascending: false }).limit(100);
    if (scope) { q = q.eq("client_id", scope.clientId); r = r.eq("client_id", scope.clientId); }
    Promise.all([q, r]).then(async ([{ data: drafts }, { data: reqs }]: any) => {
      const f4 = (drafts || []).map((d: any) => ({ d, items: form4BrandNotes(d.form_data?.firm4) })).filter((x: any) => x.items.length);
      const ids = [...new Set([...f4.map((x: any) => x.d.client_id), ...(reqs || []).map((x: any) => x.client_id)].filter(Boolean))];
      const { data: cs } = ids.length ? await db.from("clients").select("id, business_name").in("id", ids) : { data: [] };
      const C = new Map((cs || []).map((c: any) => [c.id, c.business_name]));
      const list: Row[] = [
        ...f4.map(({ d, items }: any) => ({ key: `f4:${d.id}`, source: "form4" as const, id: d.id, client_id: d.client_id, name: (C.get(d.client_id) as string) || d.form_data?.firm4?.business_name || "Firm",
          items, done: !!d.form_data.firm4.look_notes_done, when: d.updated_at, who: "Activation Meeting (4)", form_data: d.form_data })),
        ...(reqs || []).map((x: any) => { const p = parseBrandRequest(x.message)!; return { key: `rq:${x.id}`, source: "request" as const, id: x.id, client_id: x.client_id, name: (C.get(x.client_id) as string) || "Firm",
          items: [p], done: x.status !== "open", when: x.created_at, who: x.name || x.email || "Settings request" }; }),
      ];
      setRows(list.filter((x) => scope || !x.done));
    });
  }, [isAdmin, scope?.clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!isAdmin || !rows || !rows.length) return null;
  const mark = async (r: Row, done: boolean) => {
    let error: any;
    let form_data = r.form_data;
    if (r.source === "form4") {
      form_data = { ...r.form_data, firm4: { ...r.form_data.firm4, look_notes_done: done } };
      ({ error } = await db.from("activation_drafts").update({ form_data }).eq("id", r.id));
    } else {
      ({ error } = await db.from("support_requests").update({ status: done ? "closed" : "open" }).eq("id", r.id));
    }
    if (error) return toast.error(error.message);
    setRows((x) => (x || []).map((y) => (y.key === r.key ? { ...y, done, form_data } : y)).filter((y) => scope || !y.done));
    toast.success(done ? "Marked done" : "Reopened");
  };
  return (
    <div className="space-y-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.04] p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-white"><Paintbrush className="h-4 w-4 text-amber-300" /> Branding requests {scope ? "" : "waiting"} <span className="text-[11px] font-normal text-white/45">(from Activation Meeting (4) and Settings · staff only)</span></p>
      {rows.map((r) => (
        <div key={r.key} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
          <p className="mb-1 text-[11px] text-white/45">{!scope && <span className="font-semibold text-white/85">{r.name} · </span>}{r.who}{r.when ? ` · ${new Date(r.when).toLocaleDateString()}` : ""}</p>
          {r.items.map((it, i) => (
            <p key={i} className="whitespace-pre-wrap text-xs text-white/75"><span className="font-semibold text-amber-200/90">{it.label}:</span> {it.text}</p>
          ))}
          <div className="mt-2 flex items-center gap-3 text-[11px]">
            {r.done ? <span className="flex items-center gap-1 text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Done</span>
              : <button onClick={() => mark(r, true)} className="rounded-md bg-emerald-500/20 px-2 py-1 text-emerald-200 hover:bg-emerald-500/30">Mark done</button>}
            {r.done && <button onClick={() => mark(r, false)} className="text-white/45 underline">Reopen</button>}
            {r.source === "form4" && <Link to={`/admin/firm-activation/${r.client_id}`} className="text-white/45 underline">Open Form 4</Link>}
          </div>
        </div>
      ))}
    </div>
  );
}
