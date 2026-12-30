// LinkedIn post approvals (Dec 30 2026, Niko): the posts the marketing team writes for the firm, one card each.
// The firm owner picks Good (approve), Not good (says what to change) or Edit it myself (saves his own wording,
// approved; the team re-checks it before it goes out). NewLight staff, managing the account, add posts here too:
// each is run through the compliance rules first and only reaches the firm if nothing blocks it.
// Same records and stages as the Content Vault (svc_records kind 'post', src/lib/contentVault.ts). Sundays at 5 PM
// a firm owner with posts still waiting gets one to-do (firm_linkedin_review_todos, migration 0123).
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Pencil, Plus, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { contentHash, scanContent } from "@/lib/compliance/scan";
import { regimeFor } from "@/lib/compliance/rules";
import { contentText } from "@/lib/contentVault";

const db = supabase as any;
interface Post { id: string; title: string; status: string; data: Record<string, any>; scheduled_at: string | null; updated_at: string }
const isLinkedIn = (d: Record<string, any>) => (Array.isArray(d?.platforms) && d.platforms.includes("linkedin")) || d?.channel === "linkedin";
const textOf = (d: Record<string, any>) => String(d?.caption || d?.body || "");
const box = "rounded-2xl border border-white/10 bg-white/[0.04] p-5";
const field = "w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/40";

export function LinkedInPostVault() {
  const scope = getAccountScope();
  const clientId = scope?.clientId || "";
  const staff = !!scope?.asUserId; // NewLight managing the account as its owner
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [mode, setMode] = useState<Record<string, "bad" | "edit" | undefined>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  const [text, setText] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: "", body: "", when: "" });

  const load = useCallback(async () => {
    if (!clientId) return;
    const { data, error } = await db.from("svc_records").select("id, title, status, data, scheduled_at, updated_at")
      .eq("kind", "post").neq("status", "archived").order("updated_at", { ascending: false }).limit(200);
    if (error) { toast.error(error.message); setPosts([]); return; }
    setPosts(((data || []) as Post[]).filter((p) => isLinkedIn(p.data || {})));
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  const after = async (msg: string) => {
    toast.success(msg);
    setMode({}); setBusy(null);
    await db.rpc("firm_linkedin_todos_close", { p_client_id: clientId });
    load();
  };
  const decide = async (p: Post, d: "approved" | "changes") => {
    const n = (note[p.id] || "").trim();
    if (d === "changes" && !n) return toast.error("Say what you'd like changed");
    setBusy(p.id);
    const { error } = await db.rpc("svc_client_review", { p_kind: "record", p_id: p.id, p_decision: d, p_note: n || null, p_client_id: clientId });
    if (error) { setBusy(null); return toast.error(error.message); }
    after(d === "approved" ? "Marked good. It goes out on schedule." : "Sent back with your notes");
  };
  const saveEdit = async (p: Post) => {
    const t = (text[p.id] ?? textOf(p.data)).trim();
    if (!t) return toast.error("The post can't be empty");
    setBusy(p.id);
    const { error } = await db.rpc("svc_client_edit_post", { p_id: p.id, p_text: t, p_note: (note[p.id] || "").trim() || null });
    if (error) { setBusy(null); return toast.error(error.message); }
    after("Your version is saved. We check it once more before it goes out.");
  };

  const addPost = async () => {
    const title = draft.title.trim(), body = draft.body.trim();
    if (!title || !body) return toast.error("Add a title and the post");
    const data0: Record<string, any> = { platforms: ["linkedin"], format: "Text", caption: body };
    const words = contentText({ title, data: data0 });
    const r = scanContent(words, { channel: "social", regime: regimeFor(scope?.firmType) });
    if (r.verdict === "blocked" || r.verdict === "needs_fixes") {
      return toast.error(`Fix before sending: ${r.hits.filter((h) => h.sev !== "review").map((h) => h.label).slice(0, 3).join(" · ")}`);
    }
    setBusy("new");
    const compliance = { verdict: r.verdict, hash: contentHash(words), checked_at: new Date().toISOString(), checked_name: "Rules check (added from LinkedIn)",
      hits: r.hits.map((h) => ({ sev: h.sev, label: h.label, text: h.text, fix: h.fix })), ai: null };
    const { error } = await db.from("svc_records").insert({ module: "social-media", kind: "post", title, status: "in_review", client_visible: true,
      scheduled_at: draft.when ? new Date(draft.when).toISOString() : null, data: { ...data0, compliance } });
    setBusy(null);
    if (error) return toast.error(error.message);
    setDraft({ title: "", body: "", when: "" }); setAdding(false);
    toast.success("Sent to the owner for review"); load();
  };

  const waiting = (posts || []).filter((p) => p.status === "in_review");
  const back = (posts || []).filter((p) => p.status === "changes");
  const done = (posts || []).filter((p) => ["approved", "scheduled", "published"].includes(p.status)).slice(0, 10);

  return (
    <div className={box}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">LinkedIn posts to review</p>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">{waiting.length} waiting</span>
        {staff && <button onClick={() => setAdding(!adding)} className="ml-auto inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/85"><Plus className="h-3.5 w-3.5" />Add a post</button>}
      </div>
      <p className="mt-1 text-[12px] text-white/60">Read each post and pick one: <b>Good</b>, <b>Not good</b> (say what to change) or <b>Edit it myself</b>. Please review by Sunday at 5 PM: anything still waiting then goes on your to-do list.</p>

      {adding && (
        <div className="mt-3 space-y-2 rounded-xl border border-sky-400/30 bg-sky-400/[0.05] p-3">
          <input className={field} placeholder="Title (only you see it, e.g. Week 1 · M&A market note)" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <textarea className={field} rows={6} placeholder="The post, exactly as it should appear on LinkedIn" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          <label className="block text-[11px] text-white/60">Planned post date (optional)
            <input type="datetime-local" className={`${field} mt-1`} value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })} />
          </label>
          <div className="flex gap-2">
            <button disabled={busy === "new"} onClick={addPost} className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Check and send for review</button>
            <button onClick={() => setAdding(false)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80">Cancel</button>
          </div>
          <p className="text-[11px] text-white/50">The compliance rules run first. Anything they block stays here for you to fix.</p>
        </div>
      )}

      {posts === null ? <p className="mt-3 text-sm text-white/50">Loading…</p> : (
        <div className="mt-4 space-y-3">
          {waiting.length === 0 && <p className="text-sm text-white/55">Nothing waiting for you right now.</p>}
          {waiting.map((p) => {
            const m = mode[p.id];
            return (
              <div key={p.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-sm font-semibold text-white">{p.title}</p>
                  {p.scheduled_at && <span className="text-[11px] text-white/55">Planned {new Date(p.scheduled_at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>}
                </div>
                {m === "edit" ? (
                  <textarea className={`${field} mt-2`} rows={8} value={text[p.id] ?? textOf(p.data)} onChange={(e) => setText({ ...text, [p.id]: e.target.value })} />
                ) : <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-white/85">{textOf(p.data) || "(no text)"}</p>}
                {(m === "bad" || m === "edit") && (
                  <textarea className={`${field} mt-2`} rows={2} placeholder={m === "bad" ? "What should change? (required)" : "Anything to add for the team? (optional)"} value={note[p.id] || ""} onChange={(e) => setNote({ ...note, [p.id]: e.target.value })} />
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {!m && <>
                    <button disabled={busy === p.id} onClick={() => decide(p, "approved")} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><ThumbsUp className="h-3.5 w-3.5" />Good</button>
                    <button onClick={() => setMode({ ...mode, [p.id]: "bad" })} className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 px-3 py-1.5 text-xs font-semibold text-amber-200"><ThumbsDown className="h-3.5 w-3.5" />Not good</button>
                    <button onClick={() => setMode({ ...mode, [p.id]: "edit" })} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/85"><Pencil className="h-3.5 w-3.5" />Edit it myself</button>
                  </>}
                  {m === "bad" && <button disabled={busy === p.id} onClick={() => decide(p, "changes")} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Send back with my notes</button>}
                  {m === "edit" && <button disabled={busy === p.id} onClick={() => saveEdit(p)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Save my version</button>}
                  {m && <button onClick={() => setMode({ ...mode, [p.id]: undefined })} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/70">Cancel</button>}
                </div>
              </div>
            );
          })}
          {back.length > 0 && (
            <div>
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-amber-200/80">Sent back · being rewritten</p>
              {back.map((p) => <p key={p.id} className="mt-1 text-[12px] text-white/70">• {p.title}{p.data?.review_note ? ` — "${p.data.review_note}"` : ""}</p>)}
            </div>
          )}
          {done.length > 0 && (
            <div>
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">Approved</p>
              {done.map((p) => <p key={p.id} className="mt-1 inline-flex w-full items-center gap-1.5 text-[12px] text-white/70"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />{p.title}{p.data?.client_edited_at ? " · your edit" : ""}{p.status === "published" ? " · posted" : ""}</p>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
