import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, Linkedin, Loader2, Undo2 } from "lucide-react";
import rawPosts from "@/data/postLibrary.json";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { toast } from "@/hooks/use-toast";

/**
 * Post Library — /employee/posts. 255 ready-written LinkedIn posts, best first.
 * Posts ship as src/data/postLibrary.json. The app never posts for anyone: the rep copies a post,
 * publishes it by hand on LinkedIn, then taps "Mark posted" (stored per rep in nl_post_log).
 */

interface Post {
  n: number; rank: number; title: string; niche: string; step: string; kind: string; cta: string;
  hook: string; text: string; source: string; compliance: string; status: "ready" | "verify" | "hold"; flag: string;
}
const POSTS = rawPosts as Post[];
const NICHES = ["All niches", "General", "Insurance", "RIA", "Advisors", "Hybrids"];
const nicheOf = (p: Post) => (p.niche === "All" ? "General" : p.niche);

const surface = "rounded-2xl border border-white/[0.2] bg-[hsla(220,40%,9%,.94)]";
const btn = "inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold disabled:opacity-50";
const accent = "border-[hsl(211,96%,62%)] bg-[hsl(211,75%,24%)] text-white";
const quiet = "border-white/30 bg-[hsl(220,40%,13%)] text-white hover:bg-[hsl(220,40%,19%)]";
const chip = "rounded-full border border-white/25 px-2 py-0.5 text-[11px] font-semibold text-white/80";

const TABS = [
  { id: "next", label: "Next up", help: "Ready to post, best first. Copy it, post it on LinkedIn, then tap Mark posted." },
  { id: "verify", label: "Check first", help: "Good posts, but one fact needs confirming before anyone posts them. Ask Niko." },
  { id: "hold", label: "On hold", help: "Not ready yet (missing page, or needs a rewrite). Don't post these." },
  { id: "posted", label: "Posted by me", help: "Posts you marked as posted. Undo if you tapped by mistake." },
] as const;
type TabId = (typeof TABS)[number]["id"];

const copyText = (t: string) => {
  try { navigator.clipboard.writeText(t).then(() => toast({ title: "Post copied" }), () => toast({ title: "Couldn't copy", variant: "destructive" })); }
  catch { toast({ title: "Couldn't copy", variant: "destructive" }); }
};

function PostCard({ p, posted, busy, big, onMark, onUnmark }: { p: Post; posted: boolean; busy: boolean; big?: boolean; onMark: () => void; onUnmark: () => void }) {
  const [open, setOpen] = useState(!!big);
  const [src, setSrc] = useState(false);
  const lines = p.text.split("\n");
  const preview = lines.slice(0, 4).join("\n");
  const canPost = p.status === "ready";
  return (
    <div className={`${surface} p-4 space-y-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold text-white/60">#{p.n}</span>
        <span className="text-sm font-bold text-white">{p.title}</span>
        <span className={chip}>{nicheOf(p)}</span>
        <span className={chip}>{p.step}</span>
        {p.kind !== "post" && <span className={chip}>{p.kind}</span>}
        {posted && <span className="rounded-full bg-emerald-600/30 border border-emerald-400/50 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">Posted</span>}
      </div>
      {p.flag && <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-100">{p.flag}</div>}
      <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-white/90">{open ? p.text : preview}{!open && lines.length > 4 ? " …" : ""}</pre>
      <div className="flex flex-wrap gap-2">
        <button className={`${btn} ${accent}`} onClick={() => copyText(p.text)}><Copy className="h-3.5 w-3.5" />Copy post</button>
        {canPost && !posted && <button className={`${btn} ${quiet}`} disabled={busy} onClick={onMark}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Mark posted</button>}
        {posted && <button className={`${btn} ${quiet}`} disabled={busy} onClick={onUnmark}><Undo2 className="h-3.5 w-3.5" />Undo</button>}
        {lines.length > 4 && <button className={`${btn} ${quiet}`} onClick={() => setOpen(!open)}>{open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}{open ? "Less" : "Read all"}</button>}
        <button className={`${btn} ${quiet}`} onClick={() => setSrc(!src)}>{src ? "Hide sources" : "Sources"}</button>
      </div>
      {src && (
        <div className="rounded-lg border border-white/15 bg-black/20 p-3 text-[12px] text-white/70 space-y-1">
          <div><b className="text-white/90">Source:</b> {p.source || "none"}</div>
          {p.compliance && <div><b className="text-white/90">Compliance note:</b> {p.compliance}</div>}
          {p.cta && <div><b className="text-white/90">Link:</b> put any link in the first comment, never in the post.</div>}
        </div>
      )}
    </div>
  );
}

export default function PostLibrary() {
  const { user } = useWorkspace() as any;
  const uid: string | undefined = user?.id;
  const [tab, setTab] = useState<TabId>("next");
  const [niche, setNiche] = useState("All niches");
  const [q, setQ] = useState("");
  const [posted, setPosted] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [limit, setLimit] = useState(20);

  useEffect(() => {
    if (!uid) return;
    let alive = true;
    (async () => {
      const { data, error } = await (supabase as any).from("nl_post_log").select("post_n").eq("user_id", uid);
      if (!alive) return;
      if (error) toast({ title: "Couldn't load your posted list", description: error.message, variant: "destructive" });
      else setPosted(new Set((data || []).map((r: any) => r.post_n as number)));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [uid]);

  const mark = useCallback(async (n: number) => {
    if (!uid) return;
    setBusy(n);
    const { error } = await (supabase as any).from("nl_post_log").upsert({ user_id: uid, post_n: n }, { onConflict: "user_id,post_n" });
    setBusy(null);
    if (error) return toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
    setPosted((s) => new Set(s).add(n));
    toast({ title: `Post #${n} marked as posted` });
  }, [uid]);

  const unmark = useCallback(async (n: number) => {
    if (!uid) return;
    setBusy(n);
    const { error } = await (supabase as any).from("nl_post_log").delete().eq("user_id", uid).eq("post_n", n);
    setBusy(null);
    if (error) return toast({ title: "Couldn't undo", description: error.message, variant: "destructive" });
    setPosted((s) => { const x = new Set(s); x.delete(n); return x; });
  }, [uid]);

  const todayPick = useMemo(() => POSTS.find((p) => p.status === "ready" && !posted.has(p.n)), [posted]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return POSTS.filter((p) => {
      if (niche !== "All niches" && nicheOf(p) !== niche) return false;
      if (term && !(p.title + " " + p.text).toLowerCase().includes(term)) return false;
      const isPosted = posted.has(p.n);
      if (tab === "posted") return isPosted;
      if (isPosted) return false;
      return p.status === (tab === "next" ? "ready" : tab);
    }).sort((a, b) => a.rank - b.rank);
  }, [tab, niche, q, posted]);

  const counts = useMemo(() => {
    const c: Record<TabId, number> = { next: 0, verify: 0, hold: 0, posted: 0 };
    for (const p of POSTS) {
      if (posted.has(p.n)) c.posted++;
      else if (p.status === "ready") c.next++;
      else c[p.status]++;
    }
    return c;
  }, [posted]);

  useEffect(() => { setLimit(20); }, [tab, niche, q]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><Linkedin className="h-6 w-6" />Post Library</h1>
        <p className="mt-1 text-sm text-white/70">255 ready-written LinkedIn posts, best first. Copy one, post it yourself on LinkedIn, then mark it posted. The app never posts for you.</p>
      </div>

      <div className={`${surface} p-4 text-[13px] text-white/85 space-y-1`}>
        <div className="font-bold text-white">The rules (read once)</div>
        <div>1. Best days: Tuesday, Wednesday, Thursday, around 8:00 AM Pacific (11:00 AM Eastern). Three posts a week.</div>
        <div>2. Put any link in the first comment, never in the post itself.</div>
        <div>3. Reply to every comment in the first hour.</div>
        <div>4. Don't change numbers or sources. Never say "guaranteed" or claim NewLight client results.</div>
        <div>5. Posts are written in Niko's voice. Posts under Check first or On hold stay unposted until Niko clears them.</div>
      </div>

      {todayPick && tab === "next" && !q && niche === "All niches" && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-widest text-[hsl(211,96%,70%)]">Your next post</div>
          <PostCard p={todayPick} posted={false} busy={busy === todayPick.n} big onMark={() => mark(todayPick.n)} onUnmark={() => unmark(todayPick.n)} />
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`${btn} ${tab === t.id ? accent : quiet}`}>{t.label} ({counts[t.id]})</button>
        ))}
      </div>
      <p className="text-[12px] text-white/60">{TABS.find((t) => t.id === tab)?.help}</p>

      <div className="flex flex-wrap gap-2">
        <select value={niche} onChange={(e) => setNiche(e.target.value)} className="min-h-[34px] rounded-lg border border-white/30 bg-[hsl(220,40%,13%)] px-2 text-[13px] text-white">
          {NICHES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts" className="min-h-[34px] min-w-[180px] flex-1 rounded-lg border border-white/30 bg-[hsl(220,40%,13%)] px-3 text-[13px] text-white placeholder:text-white/40" />
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-white/70"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>
      ) : list.length === 0 ? (
        <div className={`${surface} p-6 text-center text-sm text-white/70`}>Nothing here.</div>
      ) : (
        <div className="space-y-3">
          {list.slice(0, limit).map((p) => (
            <PostCard key={p.n} p={p} posted={posted.has(p.n)} busy={busy === p.n} onMark={() => mark(p.n)} onUnmark={() => unmark(p.n)} />
          ))}
          {list.length > limit && <button className={`${btn} ${quiet} w-full`} onClick={() => setLimit(limit + 20)}>Show 20 more ({list.length - limit} left)</button>}
        </div>
      )}
    </div>
  );
}
