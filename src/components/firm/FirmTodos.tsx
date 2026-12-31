// The firm person's own to-do list on AI Insights (Dec 30 2026, Niko): items the system or the marketing team adds
// for them (e.g. "Review your LinkedIn posts" on Sundays at 5 PM). Read through firm_my_todos (managing-as reads the
// viewed person's list); ticking calls firm_todo_done. Shows nothing when the list is empty.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Circle, ListTodo } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { aiWords } from "@/lib/aiName";
import { useWorkspace } from "@/contexts/WorkspaceContext";

interface Todo { id: string; title: string; notes: string | null; due_on: string; urgent: boolean }
const linkFor = (t: Todo) => (String(t.notes || "").startsWith("linkedin-review:") ? "/firm/get-found/linkedin" : null);

export function FirmTodos() {
  const scope = getAccountScope();
  const [rows, setRows] = useState<Todo[]>([]);
  const { isAdmin } = useWorkspace();
  const load = useCallback(async () => {
    // Dec 31 2026: NewLight staff viewing a firm without picking a person would get their own NewLight to-dos
    // (the RPC falls back to the signed-in user). Show the firm person's list only.
    if (isAdmin && !scope?.asUserId) { setRows([]); return; }
    const { data } = await (supabase as any).rpc("firm_my_todos", { p_user_id: scope?.asUserId || null });
    setRows((data || []) as Todo[]);
  }, [scope?.asUserId, isAdmin]);
  useEffect(() => { load(); }, [load]);
  if (!rows.length) return null;
  const done = async (id: string) => {
    const { error } = await (supabase as any).rpc("firm_todo_done", { p_id: id });
    if (error) return toast.error(error.message);
    setRows((r) => r.filter((x) => x.id !== id));
  };
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <p className="inline-flex items-center gap-2 text-sm font-semibold text-white"><ListTodo className="h-4 w-4" />Your to-dos · {rows.length}</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map((t) => {
          const to = linkFor(t);
          return (
            <li key={t.id} className="flex items-start gap-2 text-[13px] text-white/85">
              <button onClick={() => done(t.id)} title="Mark done" className="mt-0.5 text-white/60 hover:text-emerald-300"><Circle className="h-4 w-4" /></button>
              <span className={t.urgent ? "font-semibold" : ""}>{aiWords(t.title)}</span>
              {to && <Link to={to} className="ml-auto shrink-0 text-[12px] text-sky-300 hover:underline">Open</Link>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
