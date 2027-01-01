// The weekly meeting report, opened (Dec 31 2026, Niko): branded with the firm's logo and color, every section with
// "What this means", NewLight's notes per section and agenda items (staff edit, the firm reads), a content-approval
// checklist with links, and "Save to vault": freezes the numbers, files the branded report in the firm's Documents
// (firm_vault_items, category 'report') and lists past reports. Rows: firm_weekly_reports (migration 0137).
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Archive, CheckSquare, ChevronDown, Download, HelpCircle, Loader2, Plus, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { downloadDoc } from "@/lib/periodReport";
import { brandedReportDoc, SECTION_HELP, type Review, type ReviewSection } from "@/lib/weeklyReview";
import { DialingWeekToggles } from "@/components/firm/DialingWeekToggles";
import { LeadMixControl } from "@/components/firm/LeadMixControl";

const db = supabase as any;
interface Row { id: string; notes: Record<string, string>; agenda: { text: string; done?: boolean }[]; status: string; saved_at: string | null; vault_item_id: string | null }
interface Past { id: string; period_label: string | null; saved_at: string | null; vault_item_id: string | null }
const safeColor = (c?: string | null) => (c && /^#[0-9a-f]{3,8}$/i.test(c.trim()) ? c.trim() : "#38bdf8");

export function WeeklyReportBody({ clientId, firmName, review, sections, canEdit }: { clientId: string; firmName: string; review: Review; sections: ReviewSection[]; canEdit: boolean }) {
  const [brand, setBrand] = useState<{ logo: string | null; color: string | null }>({ logo: null, color: null });
  const [row, setRow] = useState<Row | null>(null);
  const [past, setPast] = useState<Past[]>([]);
  const [help, setHelp] = useState<Record<string, boolean>>({});
  const [newItem, setNewItem] = useState("");
  const [busy, setBusy] = useState(false);
  const end = review.period.end;

  const load = useCallback(async () => {
    const [{ data: b }, { data: r }, { data: p }] = await Promise.all([
      db.from("client_branding").select("logo_url, calendar_logo_url, primary_color, calendar_primary_color").eq("client_id", clientId).maybeSingle(),
      db.from("firm_weekly_reports").select("id, notes, agenda, status, saved_at, vault_item_id").eq("client_id", clientId).eq("period_end", end).maybeSingle(),
      db.from("firm_weekly_reports").select("id, period_label, saved_at, vault_item_id").eq("client_id", clientId).eq("status", "saved").order("period_end", { ascending: false }).limit(12),
    ]);
    setBrand({ logo: b?.calendar_logo_url || b?.logo_url || null, color: b?.calendar_primary_color || b?.primary_color || null });
    setRow(r ? { ...r, notes: r.notes || {}, agenda: Array.isArray(r.agenda) ? r.agenda : [] } : null);
    setPast(p || []);
  }, [clientId, end]);
  useEffect(() => { load(); }, [load]);

  const upsert = async (patch: Partial<Pick<Row, "notes" | "agenda">>) => {
    const next = { notes: row?.notes || {}, agenda: row?.agenda || [], ...patch };
    const { data, error } = await db.from("firm_weekly_reports").upsert({ client_id: clientId, period_end: end, period_label: review.period.label, title: review.title, ...next, updated_at: new Date().toISOString() }, { onConflict: "client_id,period_end" }).select("id, notes, agenda, status, saved_at, vault_item_id").single();
    if (error) { toast.error(error.message); return; }
    setRow({ ...data, notes: data.notes || {}, agenda: data.agenda || [] });
  };
  const setNote = (k: string, v: string) => setRow((r) => ({ ...(r || { id: "", status: "draft", saved_at: null, vault_item_id: null, agenda: [] }), notes: { ...(r?.notes || {}), [k]: v } }) as Row);
  const saveNote = () => upsert({ notes: row?.notes || {} });
  const [ideasWeek, setIdeasWeek] = useState<string | null>(null);
  // Jan 1 2027 (Niko): Mike's LinkedIn ideas are typed here in the Monday meeting (not on his to-do list). Kept in the
  // report's notes (so the saved report shows them) and in firm_post_ideas, which the weekly drafting task reads.
  const saveIdeas = async () => {
    await upsert({ notes: row?.notes || {} });
    const { data, error } = await db.rpc("firm_submit_post_ideas", { p_client_id: clientId, p_ideas: row?.notes?.linkedin_ideas || "" });
    if (error) return toast.error(error.message);
    setIdeasWeek(data?.cleared ? null : new Date(`${data?.week_start}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
  };
  const addItem = () => { const t = newItem.trim(); if (!t) return; setNewItem(""); upsert({ agenda: [...(row?.agenda || []), { text: t, done: false }] }); };
  const toggle = (i: number) => upsert({ agenda: (row?.agenda || []).map((a, j) => (j === i ? { ...a, done: !a.done } : a)) });
  const remove = (i: number) => upsert({ agenda: (row?.agenda || []).filter((_, j) => j !== i) });

  const doc = () => brandedReportDoc({ ...review, sections }, { firm: firmName, logo: brand.logo, color: brand.color, notes: row?.notes, agenda: row?.agenda });
  const saveToVault = async () => {
    setBusy(true);
    try {
      const html = doc();
      const day = end.slice(0, 10);
      const path = `${clientId}/reports/weekly-report-${day}-${Date.now()}.doc`;
      const up = await db.storage.from("firm-vault").upload(path, new Blob([html], { type: "application/msword" }), { contentType: "application/msword" });
      if (up.error) throw up.error;
      const { data: u } = await supabase.auth.getUser();
      const { data: v, error: ve } = await db.from("firm_vault_items").insert({ client_id: clientId, title: `${review.title} · ${review.period.label.split(" · ")[0]}`, category: "report", storage_path: path, mime_type: "application/msword", size_bytes: html.length, uploaded_by: u.user?.id || null }).select("id").single();
      if (ve) throw ve;
      const { error } = await db.from("firm_weekly_reports").upsert({ client_id: clientId, period_end: end, period_label: review.period.label, title: review.title, notes: row?.notes || {}, agenda: row?.agenda || [],
        snapshot: { sections, period: review.period }, status: "saved", saved_at: new Date().toISOString(), saved_by: u.user?.id || null, vault_item_id: v.id, updated_at: new Date().toISOString() }, { onConflict: "client_id,period_end" });
      if (error) throw error;
      toast.success("Saved to the vault. It's in Documents for the firm too.");
      load();
    } catch (e) { toast.error((e as Error).message || "Couldn't save"); }
    setBusy(false);
  };
  const openPast = async (p: Past) => {
    if (!p.vault_item_id) return;
    const { data: v } = await db.from("firm_vault_items").select("storage_path").eq("id", p.vault_item_id).maybeSingle();
    if (!v?.storage_path) return toast.error("File not found");
    const { data } = await db.storage.from("firm-vault").createSignedUrl(v.storage_path, 600);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  };

  const color = safeColor(brand.color);
  const managing = !!getAccountScope()?.asUserId || canEdit;
  return (
    <div className="border-t border-white/10 p-3">
      <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-3" style={{ borderTop: `3px solid ${color}` }}>
        {brand.logo && <img src={brand.logo} alt="" className="h-9 w-9 rounded object-contain" />}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color }}>{firmName}</p>
          <p className="truncate text-base font-semibold text-white">{review.title}</p>
          <p className="text-[11px] text-white/50">{review.period.label}{row?.status === "saved" && row.saved_at ? ` · saved to the vault ${new Date(row.saved_at).toLocaleDateString()}` : " · live numbers"}</p>
        </div>
        <button onClick={() => downloadDoc(doc(), review.title)} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-white/85"><Download className="h-3.5 w-3.5" />Download</button>
        {canEdit && <button disabled={busy} onClick={saveToVault} className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 px-2.5 py-1 text-xs font-semibold text-emerald-200 disabled:opacity-50">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}Save to vault</button>}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {sections.map((s, idx) => (
          <section key={s.key} className="rounded-lg border border-white/10 bg-black/20 p-3">
            <div className="mb-2 flex items-start gap-2">
              <h3 className="flex-1 text-sm font-semibold text-white"><span className="mr-1.5 text-white/40">{idx + 1}.</span>{s.title}</h3>
              {SECTION_HELP[s.key] && <button onClick={() => setHelp({ ...help, [s.key]: !help[s.key] })} className="inline-flex items-center gap-1 text-[11px] text-sky-300"><HelpCircle className="h-3.5 w-3.5" />What this means<ChevronDown className={`h-3 w-3 transition ${help[s.key] ? "rotate-180" : ""}`} /></button>}
            </div>
            {help[s.key] && <p className="mb-2 rounded-md border border-sky-400/20 bg-sky-400/[0.06] p-2 text-[12px] text-sky-100/90">{SECTION_HELP[s.key]}</p>}
            {s.stats.length > 0 && <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {s.stats.map((x) => (
                <div key={x.label} className="rounded-md bg-white/[0.04] px-2 py-1.5">
                  <p className="text-[10px] uppercase tracking-wider text-white/45">{x.label}</p>
                  <p className="text-sm font-bold tabular-nums text-white">{x.value}{x.prev != null && <span className="ml-1 text-[10px] font-normal text-white/40">before {x.prev}</span>}</p>
                </div>
              ))}
            </div>}
            {s.lines.length > 0 && <ul className="mt-2 space-y-0.5 text-[12px] text-white/75">{s.lines.map((l) => <li key={l}>{l.startsWith("☐") ? l : `• ${l}`}</li>)}</ul>}
            {s.key === "approve" && (
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                <Link to="/firm/get-found/linkedin" className="rounded-md border border-white/15 px-2 py-1 text-white/80">Open LinkedIn posts</Link>
                <Link to="/firm/compliance/approvals" className="rounded-md border border-white/15 px-2 py-1 text-white/80">Open the Approval Queue</Link>
                <Link to="/firm/growth/compliance" className="rounded-md border border-white/15 px-2 py-1 text-white/80">Open the Content Vault</Link>
              </div>
            )}
            {s.key === "approve" && (canEdit || (row?.notes?.linkedin_ideas || "").trim()) && (
              <div className="mt-3 rounded-md border border-sky-400/25 bg-sky-400/[0.05] p-2.5">
                <p className="text-[12px] font-semibold text-white">LinkedIn post ideas for next week</p>
                <p className="mb-1.5 text-[11px] text-white/55">Fill this in during the meeting with {firmName}'s ideas. They're turned into post drafts for approval after the meeting.</p>
                {canEdit ? (
                  <textarea value={row?.notes?.linkedin_ideas || ""} onChange={(e) => setNote("linkedin_ideas", e.target.value)} onBlur={saveIdeas} rows={4}
                    placeholder={"One idea per line, rough is fine.\ne.g. Why breakaway teams are picking RIAs\nA quick win: placed a planner in Chicago in 3 weeks"}
                    className="w-full rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-[12px] text-white placeholder:text-white/30" />
                ) : <p className="whitespace-pre-wrap text-[12px] text-white/85">{row!.notes.linkedin_ideas}</p>}
                {canEdit && ideasWeek && <p className="mt-1 text-[11px] text-emerald-300/80">Saved for the week of {ideasWeek}.</p>}
              </div>
            )}
            {s.key === "agenda" && (
              <div className="mt-2 space-y-1.5">
                {(row?.agenda || []).map((a, i) => (
                  <div key={i} className="flex items-center gap-2 text-[12px] text-white/85">
                    <button disabled={!canEdit} onClick={() => toggle(i)} className="text-white/70 disabled:cursor-default">{a.done ? <CheckSquare className="h-4 w-4 text-emerald-300" /> : <Square className="h-4 w-4" />}</button>
                    <span className={a.done ? "text-white/45 line-through" : ""}>{a.text}</span>
                    {canEdit && <button onClick={() => remove(i)} className="ml-auto text-white/35 hover:text-red-300" aria-label="Remove item"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                ))}
                {canEdit && (
                  <div className="flex gap-1.5">
                    <input value={newItem} onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addItem(); }} placeholder="Add an agenda item"
                      className="h-8 flex-1 rounded-md border border-white/15 bg-white/5 px-2 text-[12px] text-white placeholder:text-white/35" />
                    <button onClick={addItem} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 text-[12px] text-white/85"><Plus className="h-3.5 w-3.5" />Add</button>
                  </div>
                )}
                {managing && <div className="space-y-2 pt-1"><DialingWeekToggles clientId={clientId} which="next" /><LeadMixControl clientId={clientId} /></div>}
              </div>
            )}
            {canEdit ? (
              <textarea value={row?.notes?.[s.key] || ""} onChange={(e) => setNote(s.key, e.target.value)} onBlur={saveNote} rows={2} placeholder="Notes for this section (the client sees them)"
                className="mt-2 w-full rounded-md border border-white/10 bg-black/30 px-2 py-1.5 text-[12px] text-white placeholder:text-white/30" />
            ) : (row?.notes?.[s.key] || "").trim() ? (
              <p className="mt-2 whitespace-pre-wrap rounded-md border-l-2 bg-white/[0.04] px-2 py-1.5 text-[12px] text-white/85" style={{ borderColor: color }}>{row!.notes[s.key]}</p>
            ) : null}
          </section>
        ))}
      </div>

      {past.length > 0 && (
        <div className="mt-3 rounded-lg border border-white/10 p-3">
          <p className="text-xs font-semibold text-white">Past weekly reports</p>
          <ul className="mt-1 space-y-1 text-[12px]">
            {past.map((p) => <li key={p.id}><button onClick={() => openPast(p)} className="text-sky-300 hover:underline">{p.period_label?.split(" · ")[0] || "Report"}</button><span className="text-white/40"> · saved {p.saved_at ? new Date(p.saved_at).toLocaleDateString() : ""}</span></li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
