/**
 * One notes timeline per profile (Dec 23 2026, Niko). Merges lead_notes (manual, voice, AI call, AI meeting, Loxo)
 * with what the app already keeps: AI Notetaker meeting recordings, dialer call notes and older manual notes
 * (crm_activities). Each entry: date and time, a source badge, a category, pinned or not. AI notes are never edited;
 * a correction is a new manual note under them. categorize / mergeNotes / filterNotes are pure (tested in
 * src/test/leadNotes.test.ts); loadLeadNotes fetches, addLeadNote saves.
 */
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";

export type NoteSource = "manual" | "ai_call" | "ai_meeting" | "voice" | "loxo" | "call" | "email_reply";
export type NoteCategory = "call_recap" | "interview_feedback" | "comp_discussion" | "client_feedback" | "follow_up" | "general";
export const NOTE_CATEGORIES: { k: NoteCategory; l: string }[] = [
  { k: "call_recap", l: "Call recap" }, { k: "interview_feedback", l: "Interview feedback" }, { k: "comp_discussion", l: "Comp discussion" },
  { k: "client_feedback", l: "Client feedback" }, { k: "follow_up", l: "Follow-up" }, { k: "general", l: "General" },
];
export const SOURCE_LABEL: Record<NoteSource, string> = { manual: "Manual", ai_call: "AI · Call", ai_meeting: "AI · Meeting", voice: "Voice note", loxo: "AI · Loxo", call: "Call note", email_reply: "Email reply" };
export const isAiSource = (s: NoteSource) => s === "ai_call" || s === "ai_meeting" || s === "loxo";

export interface NoteEntry {
  key: string; id: string | null; source: NoteSource; category: NoteCategory; body: string; at: string;
  author: string | null; pinned: boolean; corrects: string | null; editable: boolean;
}

/** Category from the words in a note (used when nobody picked one). */
export function categorize(text: string, source: NoteSource = "manual"): NoteCategory {
  const t = text.toLowerCase();
  if (/\b(comp|compensation|payout|grid|salary|bonus|transition (deal|package)|forgivable|t-?12|equity)\b/.test(t)) return "comp_discussion";
  if (/\binterview(ed|s)?\b|\bscreen(ed|ing)?\b|\bfeedback from (the )?candidate\b/.test(t)) return "interview_feedback";
  if (/\bclient (said|feedback|liked|passed|wants)\b|\bhiring manager\b|\bthe firm (said|liked|passed)\b/.test(t)) return "client_feedback";
  if (/\bfollow[- ]?up\b|\bcall (him|her|them) back\b|\bcallback\b|\bnext (week|month|step)\b|\bcheck in\b/.test(t)) return "follow_up";
  if (source === "ai_call" || source === "call" || /\b(spoke|talked|called|voicemail|left a message)\b/.test(t)) return "call_recap";
  return "general";
}

const asCategory = (c: unknown, body: string, src: NoteSource): NoteCategory =>
  NOTE_CATEGORIES.some((x) => x.k === c) ? (c as NoteCategory) : categorize(body, src);

export interface NoteSources {
  notes: { id: string; source: string; category: string; body: string; occurred_at: string; author_name: string | null; pinned: boolean; corrects: string | null }[];
  recordings: { id: string; title: string | null; started_at: string | null; created_at: string; notes: string | null; transcript: string | null }[];
  calls: { id: string; outcome: string | null; notes: string | null; called_at: string }[];
  activities: { id: string; activity_type: string | null; activity_note: string | null; created_at: string }[];
}

/** Every source → one list, pinned first, then newest first. */
export function mergeNotes(s: NoteSources): NoteEntry[] {
  const out: NoteEntry[] = [];
  for (const n of s.notes) {
    const src = (["manual", "ai_call", "ai_meeting", "voice", "loxo", "email_reply"].includes(n.source) ? n.source : "manual") as NoteSource;
    out.push({ key: `n:${n.id}`, id: n.id, source: src, category: asCategory(n.category, n.body, src), body: n.body, at: n.occurred_at, author: n.author_name, pinned: !!n.pinned, corrects: n.corrects, editable: true });
  }
  for (const r of s.recordings) {
    const body = (r.notes || "").trim() || (r.transcript ? `${r.transcript.trim().slice(0, 600)}${r.transcript.length > 600 ? "…" : ""}` : "");
    if (!body) continue;
    out.push({ key: `r:${r.id}`, id: null, source: "ai_meeting", category: categorize(body, "ai_meeting"), body: r.title ? `${r.title}\n${body}` : body, at: r.started_at || r.created_at, author: null, pinned: false, corrects: null, editable: false });
  }
  for (const c of s.calls) {
    const body = [c.outcome, (c.notes || "").trim()].filter(Boolean).join(" — ");
    if (!(c.notes || "").trim()) continue;
    out.push({ key: `c:${c.id}`, id: null, source: "call", category: categorize(body, "call"), body, at: c.called_at, author: null, pinned: false, corrects: null, editable: false });
  }
  for (const a of s.activities) {
    const body = (a.activity_note || "").trim();
    if (!body || (a.activity_type && a.activity_type !== "note")) continue;
    out.push({ key: `a:${a.id}`, id: null, source: "manual", category: categorize(body), body, at: a.created_at, author: null, pinned: false, corrects: null, editable: false });
  }
  return out.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at));
}

export type NoteFilter = "all" | "ai" | "manual" | NoteCategory;
export function filterNotes(list: NoteEntry[], f: NoteFilter): NoteEntry[] {
  if (f === "all") return list;
  if (f === "ai") return list.filter((n) => isAiSource(n.source));
  if (f === "manual") return list.filter((n) => !isAiSource(n.source));
  return list.filter((n) => n.category === f);
}

const db = supabase as any;
const ok = (p: Promise<any>) => p.then((r: any) => r.data || []).catch(() => []);
export async function loadLeadNotes(o: { leadId?: string | null; householdId?: string | null }): Promise<NoteEntry[]> {
  const firm = !!getAccountScope();
  const notesQ = o.leadId ? db.from("lead_notes").select("id, source, category, body, occurred_at, author_name, pinned, corrects").eq("lead_id", o.leadId)
    : db.from("lead_notes").select("id, source, category, body, occurred_at, author_name, pinned, corrects").eq("household_id", o.householdId);
  const [notes, recordings, calls, activities] = await Promise.all([
    ok(notesQ.order("occurred_at", { ascending: false }).limit(500)),
    o.leadId ? ok(db.from("nl_meeting_recordings").select("id, title, started_at, created_at, notes, transcript").eq("lead_id", o.leadId).limit(100)) : Promise.resolve([]),
    o.leadId ? ok(firm ? db.from("firm_calls").select("id, outcome, notes, called_at").eq("lead_id", o.leadId).limit(300) : db.from("nl_lead_call_log").select("id, outcome, notes, called_at").eq("lead_id", o.leadId).limit(300)) : Promise.resolve([]),
    o.leadId ? ok(db.from("crm_activities").select("id, activity_type, activity_note, created_at").eq("related_type", "bdr_lead").eq("related_id", o.leadId).limit(300)) : Promise.resolve([]),
  ]);
  return mergeNotes({ notes, recordings, calls, activities });
}

export async function addLeadNote(o: { leadId?: string | null; householdId?: string | null; body: string; category?: NoteCategory; corrects?: string | null; authorName?: string | null }) {
  const { data: { user } } = await supabase.auth.getUser();
  const body = o.body.trim();
  if (!body) return { error: { message: "Write the note first" } };
  return db.from("lead_notes").insert({
    client_id: getAccountScope()?.clientId ?? null, lead_id: o.leadId ?? null, household_id: o.householdId ?? null, source: "manual",
    category: o.category || categorize(body), body, corrects: o.corrects ?? null, author: user?.id, author_name: o.authorName ?? null,
  });
}
export const setNotePinned = (id: string, pinned: boolean) => db.from("lead_notes").update({ pinned }).eq("id", id);
