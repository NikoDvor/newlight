import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DataCard } from "@/components/DataCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, Lock, Plus, X, CalendarDays, ListChecks, StickyNote } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { toast } from "@/hooks/use-toast";
import { syncGrowthRules } from "@/lib/growthRules";

/**
 * Shared Growth Systems panel: Priority actions + Notes (incl. weekly client meetings).
 * Tables: growth_actions, growth_notes. Staff can add/edit everything; clients only
 * see rows that are not marked Internal only (enforced by RLS, mirrored here).
 */

export type GrowthModule = "website" | "seo" | "ads" | "social" | "ai_visibility" | "tracking" | "general";

export const GROWTH_MODULE_LABEL: Record<GrowthModule, string> = {
  website: "Website", seo: "SEO", ads: "Ads", social: "Social Media",
  ai_visibility: "AI Visibility", tracking: "Tracking & Attribution", general: "General",
};

const STAFF_ROLES = ["admin", "operator", "service_poc", "marketing_staff", "support_staff", "project_manager"];

interface ActionRow {
  id: string; module: GrowthModule; title: string; why: string | null; source: string;
  priority: string; status: string; due_date: string | null; is_private: boolean; created_at: string;
}
interface NoteRow {
  id: string; module: GrowthModule; kind: string; meeting_date: string | null; title: string | null;
  body: string; is_private: boolean; created_at: string;
}

const PRIORITY_STYLE: Record<string, string> = {
  high: "bg-red-500/15 text-red-300 border-red-500/30",
  medium: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  low: "bg-white/10 text-white/60 border-white/15",
};
const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

export function useIsGrowthStaff() {
  const { isAdmin, roles } = useWorkspace();
  return isAdmin || (roles || []).some((r) => STAFF_ROLES.includes(r.role));
}

export function GrowthWorkPanel({ module }: { module: GrowthModule }) {
  const { activeClientId } = useWorkspace();
  const isStaff = useIsGrowthStaff();
  const [actions, setActions] = useState<ActionRow[]>([]);
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [showDone, setShowDone] = useState(false);
  const [actionOpen, setActionOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);

  const load = useCallback(async () => {
    if (!activeClientId) return;
    const [a, n] = await Promise.all([
      (supabase as any).from("growth_actions").select("*").eq("client_id", activeClientId).eq("module", module)
        .order("created_at", { ascending: false }).limit(200),
      (supabase as any).from("growth_notes").select("*").eq("client_id", activeClientId).in("module", [module, "general"])
        .order("created_at", { ascending: false }).limit(50),
    ]);
    setActions((a.data as ActionRow[]) || []);
    setNotes((n.data as NoteRow[]) || []);
  }, [activeClientId, module]);

  useEffect(() => { load(); }, [load]);

  // Staff only: refresh rule-generated priority actions for this module, then reload.
  useEffect(() => {
    if (!activeClientId || !isStaff || module === "general") return;
    let cancelled = false;
    syncGrowthRules(activeClientId, module as any).then((changed) => { if (changed && !cancelled) load(); });
    return () => { cancelled = true; };
  }, [activeClientId, isStaff, module, load]);

  const visibleActions = useMemo(() => {
    const list = actions.filter((a) => (showDone ? a.status !== "open" : a.status === "open"));
    return list.sort((x, y) => (PRIORITY_RANK[x.priority] ?? 9) - (PRIORITY_RANK[y.priority] ?? 9)
      || (x.due_date || "9999").localeCompare(y.due_date || "9999"));
  }, [actions, showDone]);
  const openCount = actions.filter((a) => a.status === "open").length;

  const setStatus = async (id: string, status: "done" | "dismissed" | "open") => {
    const { error } = await (supabase as any).from("growth_actions")
      .update({ status, done_at: status === "open" ? null : new Date().toISOString() }).eq("id", id);
    if (error) { toast({ title: "Couldn't update", description: error.message, variant: "destructive" }); return; }
    load();
  };

  if (!activeClientId) return null;

  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <DataCard
        title={`Priority actions${openCount ? ` · ${openCount} open` : ""}`}
        action={
          <div className="flex items-center gap-2">
            <button type="button" className="text-[11px] text-muted-foreground hover:text-foreground" onClick={() => setShowDone((v) => !v)}>
              {showDone ? "Show open" : "Show done"}
            </button>
            {isStaff && <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => setActionOpen(true)}><Plus className="h-3.5 w-3.5" />Add</Button>}
          </div>
        }
      >
        {visibleActions.length === 0 ? (
          <ExampleRows tone="light" className="py-2" note={showDone ? "Nothing completed yet:" : "No open priority actions. They show like this:"} rows={[{ primary: "Add booking button to the homepage", secondary: "Website · high priority", meta: "Due Fri" }]} />
        ) : (
          <ul className="divide-y divide-border">
            {visibleActions.map((a) => (
              <li key={a.id} className="py-3 flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-sm font-medium ${a.status !== "open" ? "line-through text-muted-foreground" : ""}`}>{a.title}</span>
                    <Badge variant="outline" className={`text-[10px] ${PRIORITY_STYLE[a.priority] || ""}`}>{a.priority}</Badge>
                    {a.source === "meeting" && <Badge variant="outline" className="text-[10px]">From meeting</Badge>}
                    {a.source === "rule" && <Badge variant="outline" className="text-[10px]">Auto</Badge>}
                    {a.is_private && <Badge variant="outline" className="text-[10px] gap-1"><Lock className="h-2.5 w-2.5" />Internal</Badge>}
                  </div>
                  {a.why && <p className="text-xs text-muted-foreground mt-0.5">{a.why}</p>}
                  {a.due_date && <p className="text-[11px] text-muted-foreground mt-0.5">Due {new Date(a.due_date + "T00:00:00").toLocaleDateString()}</p>}
                </div>
                {isStaff && (
                  a.status === "open" ? (
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="outline" className="h-7 w-7" title="Done" onClick={() => setStatus(a.id, "done")}><Check className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Dismiss" onClick={() => setStatus(a.id, "dismissed")}><X className="h-3.5 w-3.5" /></Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="ghost" className="h-7 text-[11px] shrink-0" onClick={() => setStatus(a.id, "open")}>Reopen</Button>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </DataCard>

      <DataCard
        title="Notes & meetings"
        action={isStaff ? <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => setNoteOpen(true)}><Plus className="h-3.5 w-3.5" />Add</Button> : undefined}
      >
        {notes.length === 0 ? (
          <ExampleRows tone="light" className="py-2" note="No notes yet. Notes show like this:" rows={[{ primary: "Client prefers posts on Tuesdays and Thursdays", secondary: "Jordan", meta: "Dec 2" }]} />
        ) : (
          <ul className="divide-y divide-border max-h-[420px] overflow-y-auto">
            {notes.map((n) => (
              <li key={n.id} className="py-3">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  {n.kind === "meeting"
                    ? <Badge variant="outline" className="text-[10px] gap-1"><CalendarDays className="h-2.5 w-2.5" />Weekly meeting{n.meeting_date ? ` · ${new Date(n.meeting_date + "T00:00:00").toLocaleDateString()}` : ""}</Badge>
                    : <Badge variant="outline" className="text-[10px]">Note</Badge>}
                  {n.module === "general" && <Badge variant="outline" className="text-[10px]">General</Badge>}
                  {n.is_private && <Badge variant="outline" className="text-[10px] gap-1"><Lock className="h-2.5 w-2.5" />Internal</Badge>}
                  <span className="text-[11px] text-muted-foreground ml-auto">{new Date(n.created_at).toLocaleDateString()}</span>
                </div>
                {n.title && <p className="text-sm font-medium">{n.title}</p>}
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
      </DataCard>

      {isStaff && (
        <>
          <AddActionDialog open={actionOpen} onOpenChange={setActionOpen} clientId={activeClientId} module={module} onSaved={load} />
          <AddNoteDialog open={noteOpen} onOpenChange={setNoteOpen} clientId={activeClientId} module={module} onSaved={load} />
        </>
      )}
    </div>
  );
}

function PrivateSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
      <span>
        <span className="text-sm font-medium flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" />Internal only</span>
        <span className="block text-xs text-muted-foreground">The client won't see this.</span>
      </span>
      <Switch checked={value} onCheckedChange={onChange} />
    </label>
  );
}

function AddActionDialog({ open, onOpenChange, clientId, module, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; clientId: string; module: GrowthModule; onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [why, setWhy] = useState("");
  const [priority, setPriority] = useState("medium");
  const [due, setDue] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) { setTitle(""); setWhy(""); setPriority("medium"); setDue(""); setIsPrivate(false); } }, [open]);

  const save = async () => {
    if (!title.trim()) return;
    setSaving(true);
    const { error } = await (supabase as any).from("growth_actions").insert({
      client_id: clientId, module, title: title.trim(), why: why.trim() || null, priority,
      due_date: due || null, is_private: isPrivate, source: "manual",
    });
    setSaving(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    onOpenChange(false); onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add priority action</DialogTitle>
          <DialogDescription>{GROWTH_MODULE_LABEL[module]}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>Action *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to happen" /></div>
          <div className="space-y-1.5"><Label>Why</Label><Textarea value={why} onChange={(e) => setWhy(e.target.value)} className="min-h-[60px]" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Due</Label><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
          </div>
          <PrivateSwitch value={isPrivate} onChange={setIsPrivate} />
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-1" onClick={save} disabled={saving || !title.trim()}>Save</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AddNoteDialog({ open, onOpenChange, clientId, module, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; clientId: string; module: GrowthModule; onSaved: () => void;
}) {
  const [kind, setKind] = useState<"meeting" | "note">("meeting");
  const [scope, setScope] = useState<GrowthModule>(module);
  const [meetingDate, setMeetingDate] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [actionItems, setActionItems] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setKind("meeting"); setScope(module); setMeetingDate(new Date().toLocaleDateString("en-CA"));
      setTitle(""); setBody(""); setActionItems(""); setIsPrivate(false);
    }
  }, [open, module]);

  const save = async () => {
    if (!body.trim() && !actionItems.trim()) return;
    setSaving(true);
    const { data: note, error } = await (supabase as any).from("growth_notes").insert({
      client_id: clientId, module: scope, kind, meeting_date: kind === "meeting" ? (meetingDate || null) : null,
      title: title.trim() || null, body: body.trim(), is_private: isPrivate,
    }).select("id").single();
    if (error) { setSaving(false); toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    const items = actionItems.split("\n").map((s) => s.replace(/^[-•*\s]+/, "").trim()).filter(Boolean);
    if (items.length) {
      const { error: aErr } = await (supabase as any).from("growth_actions").insert(items.map((t) => ({
        client_id: clientId, module: scope, title: t, source: kind === "meeting" ? "meeting" : "manual",
        note_id: note.id, is_private: isPrivate,
      })));
      if (aErr) toast({ title: "Note saved, but action items failed", description: aErr.message, variant: "destructive" });
    }
    setSaving(false);
    toast({ title: items.length ? `Saved with ${items.length} priority action${items.length === 1 ? "" : "s"}` : "Saved" });
    onOpenChange(false); onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add note</DialogTitle>
          <DialogDescription>Weekly client meeting notes or a quick note.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as "meeting" | "note")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="meeting">Weekly meeting</SelectItem>
                  <SelectItem value="note">Note</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Shows in</Label>
              <Select value={scope} onValueChange={(v) => setScope(v as GrowthModule)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={module}>{GROWTH_MODULE_LABEL[module]} only</SelectItem>
                  <SelectItem value="general">Every Growth module</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {kind === "meeting" && (
            <div className="space-y-1.5"><Label>Meeting date</Label><Input type="date" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} /></div>
          )}
          <div className="space-y-1.5"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional" /></div>
          <div className="space-y-1.5"><Label>Notes</Label><Textarea value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[110px]" /></div>
          <div className="space-y-1.5">
            <Label>Action items</Label>
            <Textarea value={actionItems} onChange={(e) => setActionItems(e.target.value)} className="min-h-[70px]" placeholder={"One per line.\nEach becomes a priority action."} />
          </div>
          <PrivateSwitch value={isPrivate} onChange={setIsPrivate} />
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-1" onClick={save} disabled={saving || (!body.trim() && !actionItems.trim())}>Save</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
