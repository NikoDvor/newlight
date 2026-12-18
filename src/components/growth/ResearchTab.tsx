import { ExampleRows } from "@/components/ui/ExampleRows";
import { useEffect, useState } from "react";
import { DataCard } from "@/components/DataCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CheckCircle2, FileSearch, Lock, Pencil, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { Research } from "@/lib/growth";
import { useIsGrowthStaff } from "./GrowthWorkPanel";

/** Market research briefs. A campaign can only go live with an approved brief (enforced in the database). */

const FIELDS: { key: keyof Research; label: string; hint: string }[] = [
  { key: "audience", label: "Audience", hint: "Who exactly: titles, life stage, location, firm size" },
  { key: "competitors", label: "Competitor examples", hint: "Ads and pages competitors run, what they say, links" },
  { key: "angle", label: "Angle", hint: "The message and offer we'll lead with" },
  { key: "hypothesis", label: "Hypothesis", hint: "What we expect to happen and how we'll measure it" },
  { key: "sources", label: "Sources", hint: "Links and data behind the research" },
  { key: "notes", label: "Notes", hint: "" },
];

export function ResearchTab({ clientId, research, onChange }: { clientId: string; research: Research[]; onChange: () => void }) {
  const isStaff = useIsGrowthStaff();
  const { user } = useWorkspace();
  const [editing, setEditing] = useState<Research | null>(null);
  const [open, setOpen] = useState(false);

  const approve = async (r: Research, approved: boolean) => {
    const { error } = await (supabase as any).from("growth_research").update(approved
      ? { status: "approved", approved_by: user?.id ?? null, approved_at: new Date().toISOString() }
      : { status: "draft", approved_by: null, approved_at: null }).eq("id", r.id);
    if (error) { toast({ title: "Couldn't update", description: error.message, variant: "destructive" }); return; }
    toast({ title: approved ? "Research approved" : "Moved back to draft" });
    onChange();
  };

  return (
    <DataCard
      title="Market research"
      action={isStaff ? <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-3.5 w-3.5" />New brief</Button> : undefined}
    >
      <p className="text-xs text-muted-foreground mb-3">Every ad campaign needs an approved research brief before it can go live.</p>
      {research.length === 0 ? (
        <ExampleRows tone="light" className="py-2" note="No research yet. A research brief looks like this:" rows={[{ primary: "Retirees 60–70 within 20 miles", secondary: "Audience, competitors, offer and budget", meta: "Approved" }]} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {research.map((r) => (
            <div key={r.id} className="rounded-xl border border-border p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold">{r.title}</p>
                <div className="flex gap-1 shrink-0">
                  {r.is_private && <Badge variant="outline" className="text-[10px] gap-1"><Lock className="h-2.5 w-2.5" />Internal</Badge>}
                  <Badge variant="outline" className={`text-[10px] ${r.status === "approved" ? "border-emerald-500/40 text-emerald-400" : "text-muted-foreground"}`}>
                    {r.status === "approved" ? "Approved" : "Draft"}
                  </Badge>
                </div>
              </div>
              {(["audience", "angle", "hypothesis"] as const).map((k) => r[k] && (
                <p key={k} className="text-xs"><span className="text-muted-foreground capitalize">{k}: </span>{r[k]}</p>
              ))}
              {r.approved_at && <p className="text-[11px] text-muted-foreground">Approved {new Date(r.approved_at).toLocaleDateString()}</p>}
              {isStaff && (
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => { setEditing(r); setOpen(true); }}><Pencil className="h-3 w-3" />Edit</Button>
                  {r.status === "draft"
                    ? <Button size="sm" className="h-7 gap-1" onClick={() => approve(r, true)}><CheckCircle2 className="h-3 w-3" />Approve</Button>
                    : <Button size="sm" variant="ghost" className="h-7" onClick={() => approve(r, false)}>Back to draft</Button>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {isStaff && <ResearchDialog open={open} onOpenChange={setOpen} clientId={clientId} editing={editing} onSaved={onChange} />}
    </DataCard>
  );
}

function ResearchDialog({ open, onOpenChange, clientId, editing, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; clientId: string; editing: Research | null; onSaved: () => void;
}) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [isPrivate, setIsPrivate] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const f: Record<string, string> = { title: editing?.title || "" };
    FIELDS.forEach(({ key }) => { f[key] = (editing?.[key] as string) || ""; });
    setForm(f); setIsPrivate(editing?.is_private ?? false);
  }, [open, editing]);

  const save = async () => {
    if (!form.title?.trim()) return;
    setSaving(true);
    const row: Record<string, unknown> = { title: form.title.trim(), is_private: isPrivate };
    FIELDS.forEach(({ key }) => { row[key] = form[key]?.trim() || null; });
    const q = editing
      ? (supabase as any).from("growth_research").update(row).eq("id", editing.id)
      : (supabase as any).from("growth_research").insert({ ...row, client_id: clientId });
    const { error } = await q;
    setSaving(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    onOpenChange(false); onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit research brief" : "New research brief"}</DialogTitle>
          <DialogDescription>Done before the campaign is built.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>Title *</Label><Input value={form.title || ""} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Q1 retirees in Orange County" /></div>
          {FIELDS.map(({ key, label, hint }) => (
            <div key={key} className="space-y-1.5">
              <Label>{label}</Label>
              <Textarea value={form[key] || ""} onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))} placeholder={hint} className="min-h-[60px]" />
            </div>
          ))}
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <span className="text-sm font-medium flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" />Internal only</span>
            <Switch checked={isPrivate} onCheckedChange={setIsPrivate} />
          </label>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-1" onClick={save} disabled={saving || !form.title?.trim()}>Save</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
