// Training guide setup + objections bank (Dec 31 2026, Niko). Rules in src/lib/trainingGuide.ts (tested).
// · TrainingGuideSetup — owners and managers: 5 steps (review each item, scripts + objection answers for both sides,
//   who each item is for, an optional walkthrough video, mark ready). Progress is saved (firm_templates kind
//   'training_guide'), so they can stop and come back. Marking it ready ticks their "Set up your team's training
//   guide" to-do (trigger zz_firm_training_guide_ready).
// · ObjectionBank — objection + answer, tagged hiring firm / advisor, linked to the matching AI practice prospect;
//   everyone can drill them as flashcards.
// Training never blocks anything: people can call and use every page before it's done.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, ChevronDown, Circle, Layers, Mic, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { positionName } from "@/lib/firmModules";
import { deck, GUIDE_STEPS, guideProgress, guideSteps, isObjection, matchScenario, SIDE_LABEL, trainingOnly, type GuideItem, type GuideState, type Side, type StepKey } from "@/lib/trainingGuide";
import { scenarioByKey, scenariosFor } from "@/lib/firmPractice";
import { card, input, primary } from "@/pages/firm/FirmLeadSourcing";

const db = supabase as any;
const Box = ({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) => <div id={id} className={`scroll-mt-24 rounded-2xl border border-white/10 p-5 ${className}`} style={card}>{children}</div>;
const btn = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold";
const Primary = ({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) => <button type="button" disabled={disabled} onClick={onClick} className={`${btn} text-white disabled:opacity-40`} style={primary}>{children}</button>;
const Ghost = ({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) => <button type="button" disabled={disabled} onClick={onClick} className={`${btn} border border-white/15 text-white/80 hover:bg-white/5 disabled:opacity-40`}>{children}</button>;

export type TItem = GuideItem & { positions?: string[] | null; url?: string | null; required?: boolean; sort?: number };

/** The saved guide progress (firm_templates kind 'training_guide'). */
export function useGuide() {
  const [state, setState] = useState<GuideState | null>(null);
  const load = async () => { const { data } = await db.from("firm_templates").select("content").eq("kind", "training_guide").maybeSingle(); setState((data?.content as GuideState) || {}); };
  useEffect(() => { load(); }, []);
  const save = async (patch: Partial<GuideState>) => {
    const next = { ...(state || {}), ...patch, steps: { ...(state?.steps || {}), ...(patch.steps || {}) } };
    setState(next);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("firm_templates").upsert({ kind: "training_guide", content: next, updated_by: u.user?.id || null, updated_at: new Date().toISOString() }, { onConflict: "client_id,kind" });
    if (error) { toast.error("Couldn't save your progress", { description: error.message }); load(); }
  };
  return { state, save };
}

export function TrainingGuideSetup({ items, reload, positions, firmType, startOpen }: { items: TItem[]; reload: () => void; positions: string[]; firmType: string | null | undefined; startOpen?: boolean }) {
  const recruiter = firmType === "recruiter";
  const { state, save } = useGuide();
  const navigate = useNavigate();
  const steps = useMemo(() => guideSteps(state, items, recruiter), [state, items, recruiter]);
  const prog = guideProgress(steps);
  const [open, setOpen] = useState<boolean>(!!startOpen);
  const [step, setStep] = useState<StepKey | null>(null);
  useEffect(() => { if (state && startOpen) { setOpen(true); setStep((s) => s || prog.next || "review"); } }, [state, startOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (startOpen) setTimeout(() => document.getElementById("training-setup")?.scrollIntoView({ behavior: "smooth" }), 300); }, [startOpen]);
  if (!state) return null;
  const train = trainingOnly(items);
  const reviewed = new Set(state.reviewed || []);

  return (
    <Box id="training-setup">
      <button type="button" onClick={() => { setOpen(!open); if (!open && !step) setStep(prog.next || "review"); }} className="flex w-full items-start justify-between gap-3 text-left">
        <div>
          <p className="text-sm font-semibold text-white">{steps.ready ? "Your team's training guide is ready" : "Set up your team's training guide"}</p>
          <p className="mt-0.5 text-xs text-white/55">{prog.done} of {prog.total} steps done{steps.ready ? " · you can keep editing" : prog.next ? ` · next: ${GUIDE_STEPS.find((s) => s.k === prog.next)?.title}` : ""}. Your progress is saved, so you can stop and come back.</p>
          <div className="mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[hsl(197,92%,60%)]" style={{ width: `${(prog.done / prog.total) * 100}%` }} /></div>
        </div>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-white/50 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-4 space-y-2">
          <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11.5px] text-white/60">Training never blocks anyone: your team can call, book and use every page while you set this up.</p>
          {GUIDE_STEPS.map((s, idx) => {
            const isOpen = step === s.k;
            return (
              <div key={s.k} className={`rounded-xl border ${isOpen ? "border-sky-400/40 bg-white/[0.03]" : "border-white/10"}`}>
                <button type="button" onClick={() => setStep(isOpen ? null : s.k)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left">
                  {steps[s.k] ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" /> : <Circle className="h-4 w-4 shrink-0 text-white/40" />}
                  <span className="text-[13px] font-medium text-white">{idx + 1}. {s.title}</span>
                  <ChevronDown className={`ml-auto h-4 w-4 text-white/40 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="space-y-3 px-3 pb-3">
                    <p className="text-[12px] text-white/60">{s.help}</p>
                    {s.k === "review" && train.map((i) => <ReviewItem key={i.id} item={i} ok={reviewed.has(i.id)} onSaved={reload}
                      onOk={(v) => save({ reviewed: v ? [...reviewed, i.id] : [...reviewed].filter((x) => x !== i.id) })} />)}
                    {s.k === "review" && !train.length && <p className="text-[12px] text-amber-200/80">No training items yet. Use "Load starter training" on this page first.</p>}
                    {s.k === "scripts" && <ScriptsStep items={items} reload={reload} recruiter={recruiter} firmType={firmType} onDialerScript={() => { navigate("/firm/training?script=edit#call-script"); setTimeout(() => document.getElementById("call-script")?.scrollIntoView({ behavior: "smooth" }), 200); }} />}
                    {s.k === "positions" && (
                      <>
                        {train.map((i) => (
                          <div key={i.id} className="rounded-lg border border-white/10 p-2.5">
                            <p className="text-[12.5px] font-medium text-white">{i.title}</p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {positions.map((p) => {
                                const cur = i.positions || [];
                                const on = cur.includes(p);
                                return <button key={p} type="button" onClick={async () => {
                                  const next = on ? cur.filter((x) => x !== p) : [...cur, p];
                                  const { error } = await db.from("firm_training_items").update({ positions: next }).eq("id", i.id);
                                  if (error) toast.error(error.message); else reload();
                                }} className={`rounded-full border px-2.5 py-1 text-[11px] ${on ? "border-sky-400/50 text-sky-200" : "border-white/10 text-white/50"}`}>{positionName(p, firmType)}</button>;
                              })}
                              <span className="self-center text-[11px] text-white/40">{(i.positions || []).length ? "" : "Nothing picked = everyone"}</span>
                            </div>
                          </div>
                        ))}
                        <Primary onClick={() => save({ steps: { positions: true } })}>These are right</Primary>
                      </>
                    )}
                    {s.k === "video" && <VideoStep state={state} items={items} reload={reload} save={save} />}
                    {s.k === "ready" && (steps.ready
                      ? <div className="flex flex-wrap items-center gap-2"><p className="text-[12px] text-emerald-300">Ready since {new Date(state.ready_at!).toLocaleDateString()}. Your team sees it on this page.</p><Ghost onClick={() => save({ ready_at: null, ready_by: null })}><RotateCcw className="h-3.5 w-3.5" /> Mark not ready</Ghost></div>
                      : <>
                          {GUIDE_STEPS.filter((x) => x.k !== "ready" && x.k !== "video" && !steps[x.k]).length > 0 && <p className="text-[12px] text-amber-200/80">Still open: {GUIDE_STEPS.filter((x) => x.k !== "ready" && x.k !== "video" && !steps[x.k]).map((x) => x.title).join(", ")}. You can mark it ready anyway and finish later.</p>}
                          <Primary onClick={async () => { const { data: u } = await supabase.auth.getUser(); await save({ ready_at: new Date().toISOString(), ready_by: u.user?.id || null }); toast.success("Training guide ready for your team"); }}><CheckCircle2 className="h-3.5 w-3.5" /> Mark the guide ready</Primary>
                        </>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Box>
  );
}

function ReviewItem({ item, ok, onOk, onSaved }: { item: TItem; ok: boolean; onOk: (v: boolean) => void; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [content, setContent] = useState(item.content || "");
  useEffect(() => { setTitle(item.title); setContent(item.content || ""); }, [item.id, item.title, item.content]);
  const saveIt = async () => {
    const { error } = await db.from("firm_training_items").update({ title: title.trim() || item.title, content }).eq("id", item.id);
    if (error) return toast.error(error.message);
    setEdit(false); onSaved(); toast.success("Saved");
  };
  return (
    <div className={`rounded-lg border p-2.5 ${ok ? "border-emerald-400/30" : "border-white/10"}`}>
      <div className="flex items-center gap-2">
        {edit ? <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} /> : <p className="text-[12.5px] font-medium text-white">{item.title}</p>}
        {!edit && <button type="button" onClick={() => setEdit(true)} className="ml-auto inline-flex items-center gap-1 text-[11px] text-sky-300 hover:underline"><Pencil className="h-3 w-3" /> Edit</button>}
      </div>
      {edit ? (
        <>
          <textarea className={`${input} mt-2`} rows={8} value={content} onChange={(e) => setContent(e.target.value)} />
          <div className="mt-2 flex gap-2"><Primary onClick={saveIt}>Save</Primary><Ghost onClick={() => { setEdit(false); setTitle(item.title); setContent(item.content || ""); }}>Cancel</Ghost></div>
        </>
      ) : item.content ? <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap text-[12px] text-white/65">{item.content}</p> : null}
      <label className="mt-2 flex items-center gap-2 text-[12px] text-white/80"><input type="checkbox" checked={ok} onChange={(e) => onOk(e.target.checked)} /> Looks right</label>
    </div>
  );
}

const OPENERS: { side: Side; title: string; label: string; ph: string }[] = [
  { side: "firm", title: "Script: opening a call with a hiring firm", label: "How you open a call with a hiring firm", ph: "Hi {name}, this is Mike with Squarely Financial. I place advisors at RIAs like yours…" },
  { side: "advisor", title: "Script: opening a call with an advisor", label: "How you open a call with an advisor", ph: "Hi {name}, this is Mike with Squarely Financial. This is confidential. I work with advisors who…" },
];

function ScriptsStep({ items, reload, recruiter, firmType, onDialerScript }: { items: TItem[]; reload: () => void; recruiter: boolean; firmType: string | null | undefined; onDialerScript: () => void }) {
  const sides = recruiter ? OPENERS : [{ side: "firm" as Side, title: "Script: opening a call", label: "How you open a call", ph: "Hi {name}, this is…" }];
  return (
    <div className="space-y-3">
      {sides.map((o) => <OpenerBox key={o.title} o={o} item={items.find((i) => i.title === o.title)} reload={reload} count={items.length} />)}
      <div className="rounded-lg border border-white/10 p-2.5 text-[12px] text-white/70">
        The script your team reads on calls lives on the Dialer: <b>Dialer → Script (top right) → Edit script</b>.
        <div className="mt-1.5"><Ghost onClick={onDialerScript}>Open the call script below</Ghost></div>
      </div>
      <ObjectionBank items={items} reload={reload} canManage recruiter={recruiter} firmType={firmType} compact />
    </div>
  );
}

function OpenerBox({ o, item, reload, count }: { o: { side: Side; title: string; label: string; ph: string }; item?: TItem; reload: () => void; count: number }) {
  const [v, setV] = useState(item?.content || "");
  useEffect(() => { setV(item?.content || ""); }, [item?.id, item?.content]);
  const saveIt = async () => {
    const { error } = item
      ? await db.from("firm_training_items").update({ content: v }).eq("id", item.id)
      : await db.from("firm_training_items").insert({ title: o.title, kind: "script", content: v, required: true, positions: [], sort: count });
    if (error) return toast.error(error.message);
    toast.success("Saved"); reload();
  };
  return (
    <label className="block text-[12px] text-white/70">{o.label}
      <textarea className={`${input} mt-1`} rows={4} placeholder={o.ph} value={v} onChange={(e) => setV(e.target.value)} />
      <div className="mt-1.5"><Ghost disabled={!v.trim() || v === (item?.content || "")} onClick={saveIt}>Save</Ghost></div>
    </label>
  );
}

function VideoStep({ state, items, reload, save }: { state: GuideState; items: TItem[]; reload: () => void; save: (p: Partial<GuideState>) => Promise<void> }) {
  const [url, setUrl] = useState(state.video_url || "");
  const item = items.find((i) => i.title === "Walkthrough video");
  return (
    <div className="space-y-2 text-[12px] text-white/70">
      <p className="flex items-center gap-1.5"><Mic className="h-3.5 w-3.5" /> How: in Zoom, start a meeting by yourself → Record → share your screen and talk through a call → End. Zoom gives you a link under Recordings. Loom works the same way.</p>
      <div className="flex gap-2">
        <input className={input} placeholder="https://zoom.us/rec/… or https://www.loom.com/share/…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Primary disabled={!/^https:\/\/\S+\.\S+/.test(url.trim())} onClick={async () => {
          const u = url.trim();
          const { error } = item
            ? await db.from("firm_training_items").update({ url: u }).eq("id", item.id)
            : await db.from("firm_training_items").insert({ title: "Walkthrough video", kind: "video", content: "Watch how calls are run here, then mark this done.", url: u, required: false, positions: [], sort: items.length });
          if (error) return toast.error(error.message);
          await save({ video_url: u, steps: { video: true } }); reload(); toast.success("Video added to training");
        }}>Save link</Primary>
      </div>
      <Ghost onClick={() => save({ steps: { video: true } })}>Skip for now</Ghost>
    </div>
  );
}

/** Objections bank: what they say + your answer, by side, with flashcards and the matching practice prospect. */
export function ObjectionBank({ items, reload, canManage, recruiter, firmType, compact, onPractice }: { items: TItem[]; reload: () => void; canManage: boolean; recruiter: boolean; firmType: string | null | undefined; compact?: boolean; onPractice?: (key: string) => void }) {
  const objs = items.filter(isObjection);
  const scenarios = scenariosFor(firmType);
  const [d, setD] = useState<{ q: string; a: string; side: Side; scenario: string | "auto" }>({ q: "", a: "", side: "firm", scenario: "auto" });
  const [cards, setCards] = useState(false);
  const auto = d.q.trim() ? matchScenario(d.q, d.side) : null;
  const add = async () => {
    if (!d.q.trim() || !d.a.trim()) return toast.error("Type the objection and your answer");
    const scenario = d.scenario === "auto" ? (auto && scenarioByKey(auto) && scenarios.some((s) => s.key === auto) ? auto : null) : d.scenario || null;
    const { error } = await db.from("firm_training_items").insert({ title: d.q.trim(), kind: "objection", content: d.a.trim(), required: false, positions: [], sort: items.length, meta: { side: recruiter ? d.side : "firm", scenario } });
    if (error) return toast.error(error.message);
    setD({ q: "", a: "", side: d.side, scenario: "auto" }); reload(); toast.success("Added to your objections");
  };
  const sides: Side[] = recruiter ? ["firm", "advisor"] : ["firm"];
  const label = (s: Side) => (recruiter ? (s === "firm" ? "Hiring firms" : "Advisors") : "Prospects");
  const inner = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-white">Objections bank</p>
          <p className="text-xs text-white/50">{sides.map((s) => `${objs.filter((o) => (o.meta?.side || "firm") === s).length} ${label(s).toLowerCase()}`).join(" · ")}{recruiter ? " · Never ask an advisor for a client list or client names." : ""}</p>
        </div>
        {objs.some((o) => String(o.content || "").trim()) && <Ghost onClick={() => setCards(!cards)}><Layers className="h-3.5 w-3.5" /> {cards ? "Close flashcards" : "Drill as flashcards"}</Ghost>}
      </div>
      {cards && <Flashcards items={items} recruiter={recruiter} onPractice={onPractice} />}
      {canManage && (
        <div className="mt-3 rounded-lg border border-white/10 p-2.5">
          <div className="grid gap-2 md:grid-cols-[1fr_auto]">
            <input className={input} placeholder={recruiter ? (d.side === "firm" ? "What the hiring firm says (e.g. \"Your fee is too high\")" : "What the advisor says (e.g. \"My clients won't follow me\")") : "What they say"} value={d.q} onChange={(e) => setD({ ...d, q: e.target.value })} />
            {recruiter && <select className={input} value={d.side} onChange={(e) => setD({ ...d, side: e.target.value as Side })}><option value="firm">Hiring firm</option><option value="advisor">Advisor</option></select>}
          </div>
          <textarea className={`${input} mt-2`} rows={3} placeholder="Your answer, in your own words" value={d.a} onChange={(e) => setD({ ...d, a: e.target.value })} />
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-white/55">
            Practice prospect:
            <select className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[11.5px] text-white" value={d.scenario} onChange={(e) => setD({ ...d, scenario: e.target.value })}>
              <option value="auto">{auto && scenarios.some((s) => s.key === auto) ? `Auto: ${scenarioByKey(auto)?.title}` : "Auto (none matches yet)"}</option>
              <option value="">None</option>
              {scenarios.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
            </select>
            <span className="ml-auto"><Primary onClick={add}><Plus className="h-3.5 w-3.5" /> Add objection</Primary></span>
          </div>
        </div>
      )}
      {!compact && sides.map((s) => {
        const list = objs.filter((o) => (o.meta?.side || "firm") === s);
        return list.length > 0 && (
          <div key={s} className="mt-3">
            {recruiter && <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">{label(s)}</p>}
            <div className="space-y-2">{list.map((o) => <ObjectionRow key={o.id} o={o} canManage={canManage} reload={reload} onPractice={onPractice} />)}</div>
          </div>
        );
      })}
      {compact && objs.length > 0 && <div className="mt-3 space-y-2">{objs.map((o) => <ObjectionRow key={o.id} o={o} canManage reload={reload} />)}</div>}
    </>
  );
  return compact ? <div className="rounded-lg border border-white/10 p-2.5">{inner}</div> : <Box id="objections">{inner}</Box>;
}

function ObjectionRow({ o, canManage, reload, onPractice }: { o: TItem; canManage: boolean; reload: () => void; onPractice?: (k: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [a, setA] = useState(o.content || "");
  const sc = o.meta?.scenario ? scenarioByKey(o.meta.scenario) : null;
  return (
    <div className="rounded-lg border border-white/10 p-2.5">
      <div className="flex items-start gap-2">
        <p className="text-[12.5px] font-medium text-white">"{o.title}"</p>
        <span className="ml-auto shrink-0 text-[10.5px] text-white/40">{o.meta?.side ? SIDE_LABEL[o.meta.side] : ""}</span>
        {canManage && <button type="button" onClick={() => setEdit(!edit)} className="text-white/40 hover:text-white"><Pencil className="h-3.5 w-3.5" /></button>}
        {canManage && <button type="button" onClick={async () => { await db.from("firm_training_items").delete().eq("id", o.id); reload(); }} className="text-white/30 hover:text-red-300"><Trash2 className="h-3.5 w-3.5" /></button>}
      </div>
      {edit ? (
        <div className="mt-1.5"><textarea className={input} rows={3} value={a} onChange={(e) => setA(e.target.value)} />
          <div className="mt-1.5"><Ghost onClick={async () => { const { error } = await db.from("firm_training_items").update({ content: a }).eq("id", o.id); if (error) return toast.error(error.message); setEdit(false); reload(); }}>Save</Ghost></div></div>
      ) : <p className="mt-1 whitespace-pre-wrap text-[12px] text-white/70">{o.content || <span className="text-amber-200/80">No answer yet</span>}</p>}
      {sc && <p className="mt-1.5 text-[11px] text-white/45">Practice prospect: {sc.title}{onPractice && <> · <button type="button" onClick={() => onPractice(sc.key)} className="text-sky-300 hover:underline">Practice this</button></>}</p>}
    </div>
  );
}

function Flashcards({ items, recruiter, onPractice }: { items: TItem[]; recruiter: boolean; onPractice?: (k: string) => void }) {
  const [side, setSide] = useState<Side | "all">("all");
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6) + 1);
  const cards = useMemo(() => deck(items, side, seed), [items, side, seed]);
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  useEffect(() => { setI(0); setShow(false); }, [side, seed]);
  const c = cards[i];
  const sc = c?.meta?.scenario ? scenarioByKey(c.meta.scenario) : null;
  return (
    <div className="mt-3 rounded-xl border border-sky-400/30 bg-sky-400/[0.05] p-3">
      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-white/60">
        {recruiter && (["all", "firm", "advisor"] as const).map((s) => <button key={s} type="button" onClick={() => setSide(s)} className={`rounded-full border px-2.5 py-0.5 ${side === s ? "border-sky-400/60 text-white" : "border-white/15"}`}>{s === "all" ? "Both" : s === "firm" ? "Hiring firms" : "Advisors"}</button>)}
        <span className="ml-auto">{cards.length ? `${i + 1} of ${cards.length}` : "No answered objections here yet"}</span>
        <button type="button" onClick={() => setSeed(seed + 7)} className="text-sky-300 hover:underline">Shuffle</button>
      </div>
      {c && (
        <>
          <p className="mt-3 text-[11px] uppercase tracking-wider text-white/45">{c.meta?.side ? SIDE_LABEL[c.meta.side] : "They say"}</p>
          <p className="mt-1 text-base font-semibold text-white">"{c.title}"</p>
          <p className="mt-1 text-[11.5px] text-white/50">Say your answer out loud, then check it.</p>
          {show ? <p className="mt-2 whitespace-pre-wrap rounded-lg border border-white/10 bg-white/[0.04] p-2.5 text-[13px] text-white/85">{c.content}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {!show ? <Primary onClick={() => setShow(true)}>Show answer</Primary> : <Primary onClick={() => { setShow(false); setI((i + 1) % cards.length); }}>Next card</Primary>}
            {sc && onPractice && <Ghost onClick={() => onPractice(sc.key)}>Practice with the AI prospect: {sc.title}</Ghost>}
          </div>
        </>
      )}
    </div>
  );
}
