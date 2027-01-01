// The firm person's own to-do list on AI Insights (Dec 30 2026, Niko): items the system or the marketing team adds
// for them (e.g. "Review your LinkedIn posts" on Sundays at 5 PM). Read through firm_my_todos (managing-as reads the
// viewed person's list); ticking calls firm_todo_done. Shows nothing when the list is empty.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Circle, ListTodo } from "lucide-react";
import { guideFor } from "@/lib/todoGuides";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { aiWords } from "@/lib/aiName";
import { useWorkspace } from "@/contexts/WorkspaceContext";

interface Todo { id: string; title: string; notes: string | null; due_on: string; urgent: boolean }
const linkFor = (t: Todo) => (String(t.notes || "").startsWith("linkedin-review:") ? "/firm/get-found/linkedin" : guideFor(t.notes)?.to || null);

export function FirmTodos() {
  const scope = getAccountScope();
  const [rows, setRows] = useState<Todo[]>([]);
  const [howOpen, setHowOpen] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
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
  // Dec 31 2026: a to-do answered in place (e.g. "How many placements have you made?").
  const submit = async (t: Todo, inp: NonNullable<ReturnType<typeof guideFor>>["input"]) => {
    if (!inp || !scope?.clientId) return;
    const raw = String(answer[t.id] || "").trim();
    const n = Number(raw.replace(/[^\d]/g, ""));
    if (inp.text ? raw.length < 3 : (!raw || !Number.isFinite(n))) return toast.error(inp.text ? "Type at least one idea first" : "Type a number first");
    setSaving(t.id);
    const { error } = await (supabase as any).rpc(inp.rpc, { p_client_id: scope.clientId, [inp.arg]: inp.text ? raw : n });
    setSaving(null);
    if (error) return toast.error(error.message);
    toast.success(inp.done);
    setRows((r) => r.filter((x) => x.id !== t.id));
  };
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <p className="inline-flex items-center gap-2 text-sm font-semibold text-white"><ListTodo className="h-4 w-4" />Your to-dos · {rows.length}</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map((t) => {
          const to = linkFor(t);
          const g = guideFor(t.notes);
          const how = howOpen === t.id;
          return (
            <li key={t.id} className="text-[13px] text-white/85">
              <div className="flex items-start gap-2">
                <button onClick={() => done(t.id)} title="Mark done" className="mt-0.5 text-white/60 hover:text-emerald-300"><Circle className="h-4 w-4" /></button>
                <span className={t.urgent ? "font-semibold" : ""}>{aiWords(t.title)}</span>
                <span className="ml-auto flex shrink-0 items-center gap-3">
                  {g && <button type="button" onClick={() => setHowOpen(how ? null : t.id)} className="inline-flex items-center gap-1 text-[12px] text-white/60 hover:text-white">Show me how <ChevronDown className={`h-3 w-3 transition-transform ${how ? "rotate-180" : ""}`} /></button>}
                  {to && <Link to={to} className="text-[12px] font-semibold text-sky-300 hover:underline">{g?.button || "Open"}</Link>}
                </span>
              </div>
              {g?.input && (
                <div className="ml-6 mt-1.5 flex flex-wrap items-center gap-2">
                  <label className="text-[12px] text-white/60" htmlFor={`todo-in-${t.id}`}>{g.input.label}</label>
                  {g.input.text ? (
                    <textarea id={`todo-in-${t.id}`} rows={4} value={answer[t.id] || ""} onChange={(e) => setAnswer({ ...answer, [t.id]: e.target.value })} placeholder={g.input.placeholder}
                      className="w-full rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-[12px] text-white placeholder:text-white/35" />
                  ) : (
                  <input id={`todo-in-${t.id}`} inputMode="numeric" value={answer[t.id] || ""} onChange={(e) => setAnswer({ ...answer, [t.id]: e.target.value })}
                    onKeyDown={(e) => { if (e.key === "Enter") submit(t, g.input); }} placeholder={g.input.placeholder}
                    className="h-8 w-28 rounded-md border border-white/15 bg-white/5 px-2 text-[12px] text-white placeholder:text-white/35" />
                  )}
                  <button type="button" disabled={saving === t.id} onClick={() => submit(t, g.input)} className="rounded-md bg-white px-2.5 py-1 text-[12px] font-semibold text-[hsl(220,40%,12%)] disabled:opacity-50">{saving === t.id ? "Saving…" : g.input.text ? "Send" : "Save"}</button>
                </div>
              )}
              {g && how && (
                <div className="ml-6 mt-1.5 rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                  <ol className="list-decimal space-y-1 pl-4 text-[12px] text-white/75">{g.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {g.to && <Link to={g.to} className="rounded-md px-2.5 py-1 text-[12px] font-semibold text-white" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>{g.button}</Link>}
                    {g.clears && <span className="text-[11px] text-white/45">{g.clears}</span>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-white/40">Everything else (weekly check-ins, texting registration, Loxo, your lead lists) is handled by your marketing team.</p>
    </div>
  );
}
