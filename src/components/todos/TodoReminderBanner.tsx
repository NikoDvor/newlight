import { useCallback, useEffect, useState } from "react";
import { AI_NAME, aiWords } from "@/lib/aiName";
import { AlertTriangle, Bell, Check, Clock, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { dueReminders, localToday, nextRemindAt, type Todo } from "@/lib/todos";

/**
 * Dec 18 2026 (Niko): to-do reminders show as a notice at the top of AI Growth Advisor (and the employee to-do page)
 * for the signed-in person's own list. No email. Which reminders show is decided by dueReminders in src/lib/todos.ts.
 */
const db = supabase as any;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });

export function TodoReminderBanner() {
  const [me, setMe] = useState<string | null>(null);
  const [items, setItems] = useState<Todo[]>([]);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async (uid: string) => {
    const since = new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 10);
    const { data } = await db.from("nl_todos").select("*").eq("user_id", uid)
      .or(`remind_at.not.is.null,and(template_id.not.is.null,due_on.gte.${since})`).limit(1000);
    setItems((data || []) as Todo[]);
  }, []);

  useEffect(() => {
    let h: ReturnType<typeof setInterval> | undefined;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id;
      if (!uid) return;
      setMe(uid); load(uid);
      h = setInterval(() => { setNow(new Date()); load(uid); }, 60_000);
    })();
    return () => { if (h) clearInterval(h); };
  }, [load]);

  const due = dueReminders(items, now);
  if (!me || due.length === 0) return null;

  const dismiss = async (t: Todo) => {
    const patch = t.is_template ? { remind_at: nextRemindAt(t.remind_at!, t.recur, new Date()) } : { reminded_at: new Date().toISOString() };
    setItems((xs) => xs.map((x) => (x.id === t.id ? { ...x, ...patch } : x)));
    await db.from("nl_todos").update(patch).eq("id", t.id);
  };
  const done = async (t: Todo) => {
    if (t.is_template) {
      const day = localToday(new Date(t.remind_at!));
      const copy = items.find((x) => x.template_id === t.id && x.due_on === day);
      if (copy) await db.from("nl_todos").update({ done_at: new Date().toISOString() }).eq("id", copy.id);
      else await db.from("nl_todos").insert({ user_id: me, title: t.title, due_on: day, source: "recurring", template_id: t.id, created_by: me, done_at: new Date().toISOString() });
      await dismiss(t);
    } else {
      await db.from("nl_todos").update({ done_at: new Date().toISOString() }).eq("id", t.id);
      setItems((xs) => xs.map((x) => (x.id === t.id ? { ...x, done_at: new Date().toISOString() } : x)));
    }
    toast.success(`Done: ${aiWords(t.title)}`);
    load(me);
  };
  const snooze = async (t: Todo) => {
    const at = new Date(Date.now() + 15 * 60000).toISOString();
    setItems((xs) => xs.map((x) => (x.id === t.id ? { ...x, remind_at: at } : x)));
    await db.from("nl_todos").update({ remind_at: at }).eq("id", t.id);
  };

  return (
    <div className="space-y-2" role="status" aria-live="polite">
      {due.map((t) => (
        <div key={t.id} className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 ${t.urgent ? "border-red-400/50 bg-red-500/15" : t.is_template ? "border-sky-400/40 bg-sky-500/10" : "border-amber-300/40 bg-amber-400/10"}`}>
          {t.urgent ? <AlertTriangle className="h-4 w-4 shrink-0 text-red-300" /> : <Bell className="h-4 w-4 shrink-0 text-amber-200" />}
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-semibold ${t.urgent ? "text-red-100" : "text-white"}`}>{t.urgent ? "Urgent today: " : "Reminder: "}{aiWords(t.title)}</p>
            <p className="text-[11px] text-white/50">Set for {when(t.remind_at!)}{t.notes ? ` · ${aiWords(t.notes.split("\n")[0])}` : ""}</p>
          </div>
          <button type="button" onClick={() => done(t)} className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"><Check className="h-3.5 w-3.5" />Done</button>
          {!t.is_template && <button type="button" onClick={() => snooze(t)} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-white/75 hover:text-white"><Clock className="h-3.5 w-3.5" />15 min</button>}
          <button type="button" onClick={() => dismiss(t)} aria-label="Dismiss" className="rounded-md p-1 text-white/45 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}
