import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useState } from "react";
import { DataCard } from "@/components/DataCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Lock, Pencil, Target, ArrowUp, ArrowDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useIsGrowthStaff } from "@/components/growth/GrowthWorkPanel";

/**
 * SEO and AI Visibility campaigns (growth_campaigns).
 * A campaign = goal + targets (keywords for SEO, AI questions for AI Visibility) + plan + dates + status.
 * Results are read live from existing data, not typed in:
 *  - SEO: tracked position of each target keyword (seo_keywords) and content pieces aimed at the targets.
 *  - AI Visibility: how often the client was cited for each target question, before vs. since the start date.
 */

export type CampaignModule = "seo" | "ai_visibility";
type Status = "planned" | "active" | "paused" | "done";
interface Campaign {
  id: string; client_id: string; module: CampaignModule; name: string; goal: string | null; targets: string[];
  plan: string | null; start_date: string | null; end_date: string | null; status: Status; is_private: boolean; created_at: string;
}

const STATUS_LABEL: Record<Status, string> = { planned: "Planned", active: "Active", paused: "Paused", done: "Done" };
const STATUS_CLASS: Record<Status, string> = {
  planned: "bg-muted text-muted-foreground", active: "bg-emerald-500/10 text-emerald-400",
  paused: "bg-amber-500/10 text-amber-300", done: "bg-primary/10 text-primary",
};
const sb = supabase as any;
const norm = (s: string) => s.trim().toLowerCase();
const empty = { name: "", goal: "", targets: "", plan: "", start_date: "", end_date: "", status: "planned" as Status, is_private: false };

export function CampaignsTab({ clientId, module }: { clientId: string; module: CampaignModule }) {
  const isStaff = useIsGrowthStaff();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [keywords, setKeywords] = useState<any[]>([]);
  const [content, setContent] = useState<any[]>([]);
  const [checks, setChecks] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const isSeo = module === "seo";

  const load = useCallback(async () => {
    const c = await sb.from("growth_campaigns").select("*").eq("client_id", clientId).eq("module", module)
      .order("created_at", { ascending: false });
    setCampaigns((c.data as Campaign[]) || []);
    if (isSeo) {
      const [k, o] = await Promise.all([
        sb.from("seo_keywords").select("keyword, position, previous_position, clicks").eq("client_id", clientId),
        sb.from("seo_content_opportunities").select("target_keyword, status").eq("client_id", clientId),
      ]);
      setKeywords(k.data || []); setContent(o.data || []);
    } else {
      const since = new Date(Date.now() - 365 * 86_400_000).toISOString();
      const ch = await sb.from("ai_citation_checks").select("query_text, cited, checked_at")
        .eq("client_id", clientId).gte("checked_at", since).limit(5000);
      setChecks(ch.data || []);
    }
  }, [clientId, module, isSeo]);
  useEffect(() => { load(); }, [load]);

  const openNew = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (c: Campaign) => {
    setEditing(c);
    setForm({ name: c.name, goal: c.goal || "", targets: (c.targets || []).join("\n"), plan: c.plan || "",
      start_date: c.start_date || "", end_date: c.end_date || "", status: c.status, is_private: c.is_private });
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) return;
    const targets = Array.from(new Set(form.targets.split("\n").map((t) => t.trim()).filter(Boolean)));
    const row = {
      client_id: clientId, module, name: form.name.trim(), goal: form.goal.trim() || null, targets,
      plan: form.plan.trim() || null, start_date: form.start_date || null, end_date: form.end_date || null,
      status: form.status, is_private: form.is_private,
    };
    setSaving(true);
    const res = editing
      ? await sb.from("growth_campaigns").update(row).eq("id", editing.id)
      : await sb.from("growth_campaigns").insert(row);
    if (!res.error && !isSeo && targets.length) {
      // Make sure every target question is in the client's monitored set so citation checks cover it.
      const { data: existing } = await sb.from("ai_citation_queries").select("id, query_text, is_active").eq("client_id", clientId);
      const have = new Map<string, any>(((existing as any[]) || []).map((q) => [norm(q.query_text), q]));
      const missing = targets.filter((t) => !have.has(norm(t))).map((t) => ({ client_id: clientId, query_text: t, is_active: true }));
      const inactive = targets.map((t) => have.get(norm(t))).filter((q) => q && !q.is_active).map((q) => q.id);
      if (missing.length) await sb.from("ai_citation_queries").insert(missing);
      if (inactive.length) await sb.from("ai_citation_queries").update({ is_active: true }).in("id", inactive);
    }
    setSaving(false);
    if (res.error) { toast({ title: "Couldn't save campaign", description: res.error.message, variant: "destructive" }); return; }
    setOpen(false);
    load();
  };

  const seoResults = (c: Campaign) => {
    const byKw = new Map(keywords.map((k) => [norm(k.keyword), k]));
    const rows = (c.targets || []).map((t) => ({ target: t, kw: byKw.get(norm(t)) }));
    const targetSet = new Set((c.targets || []).map(norm));
    const pieces = content.filter((o) => o.target_keyword && targetSet.has(norm(o.target_keyword)));
    return { rows, pieces: pieces.length };
  };

  const aiResults = (c: Campaign) => {
    const start = c.start_date ? new Date(c.start_date).getTime() : null;
    return (c.targets || []).map((t) => {
      const mine = checks.filter((x) => norm(x.query_text) === norm(t));
      const before = start === null ? [] : mine.filter((x) => new Date(x.checked_at).getTime() < start);
      const since = start === null ? mine : mine.filter((x) => new Date(x.checked_at).getTime() >= start);
      const rate = (a: any[]) => (a.length ? `${a.filter((x) => x.cited).length}/${a.length}` : "—");
      return { target: t, before: rate(before), since: rate(since) };
    });
  };

  const pastEnd = (c: Campaign) => c.status === "active" && c.end_date && new Date(c.end_date) < new Date(new Date().toDateString());

  return (
    <DataCard
      title={isSeo ? "SEO campaigns" : "AI Visibility campaigns"}
      action={isStaff ? <Button size="sm" variant="outline" className="h-7 gap-1" onClick={openNew}><Plus className="h-3.5 w-3.5" /> New campaign</Button> : undefined}
    >
      {campaigns.length === 0 ? (
        <ExampleRows tone="light" className="py-2" note={isSeo
            ? "No SEO campaigns yet. A campaign sets a goal, the keywords to win, the content plan and the dates:"
            : "No AI Visibility campaigns yet. A campaign sets a goal, the questions people ask AI assistants where the client should be named, and the plan:"}
          rows={isSeo ? [{ primary: "Rank for \"retirement planning [city]\"", secondary: "8 keywords · 4 pages · Jan–Mar", meta: "Planned" }] : [{ primary: "Get named for \"who helps with retirement in [city]?\"", secondary: "12 prompts · ChatGPT, Gemini, Perplexity", meta: "Planned" }]} />
      ) : (
        <div className="grid gap-3">
          {campaigns.map((c) => (
            <div key={c.id} className="rounded-lg border p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{c.name}</span>
                    <Badge className={`text-[10px] ${STATUS_CLASS[c.status]}`}>{STATUS_LABEL[c.status]}</Badge>
                    {c.is_private && <Badge variant="outline" className="text-[10px] gap-1"><Lock className="h-3 w-3" />Internal</Badge>}
                    {pastEnd(c) && <Badge className="text-[10px] bg-red-500/10 text-red-400">Past end date</Badge>}
                  </div>
                  {c.goal && <p className="text-sm text-muted-foreground mt-0.5">{c.goal}</p>}
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {c.start_date ? new Date(c.start_date + "T00:00").toLocaleDateString() : "No start date"}
                    {" → "}
                    {c.end_date ? new Date(c.end_date + "T00:00").toLocaleDateString() : "open-ended"}
                  </p>
                </div>
                {isStaff && <Button size="sm" variant="ghost" className="h-7 gap-1 shrink-0" onClick={() => openEdit(c)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>}
              </div>

              {c.plan && <p className="text-sm mt-2 whitespace-pre-wrap">{c.plan}</p>}

              {(c.targets || []).length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  {isSeo ? (() => {
                    const r = seoResults(c);
                    return (
                      <>
                        <table className="w-full text-xs">
                          <thead><tr className="text-muted-foreground text-left">
                            <th className="py-1 font-medium">Keyword</th><th className="py-1 font-medium">Position</th><th className="py-1 font-medium">Change</th>
                          </tr></thead>
                          <tbody>
                            {r.rows.map(({ target, kw }) => {
                              const delta = kw && kw.position != null && kw.previous_position != null ? kw.previous_position - kw.position : null;
                              return (
                                <tr key={target} className="border-t">
                                  <td className="py-1.5">{target}</td>
                                  <td className="py-1.5">{kw ? (kw.position ?? "—") : <span className="text-muted-foreground">Not tracked in Rankings</span>}</td>
                                  <td className="py-1.5">
                                    {delta === null || delta === 0 ? "—" : delta > 0
                                      ? <span className="text-emerald-400 inline-flex items-center"><ArrowUp className="h-3 w-3" />{delta}</span>
                                      : <span className="text-red-400 inline-flex items-center"><ArrowDown className="h-3 w-3" />{-delta}</span>}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        <p className="text-xs text-muted-foreground mt-2">Content ideas aimed at these keywords (SEO → Content): {r.pieces}</p>
                      </>
                    );
                  })() : (
                    <table className="w-full text-xs">
                      <thead><tr className="text-muted-foreground text-left">
                        <th className="py-1 font-medium">Question</th>
                        <th className="py-1 font-medium">Cited before start</th>
                        <th className="py-1 font-medium">Cited since start</th>
                      </tr></thead>
                      <tbody>
                        {aiResults(c).map((r) => (
                          <tr key={r.target} className="border-t">
                            <td className="py-1.5">{r.target}</td><td className="py-1.5">{r.before}</td><td className="py-1.5">{r.since}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit campaign" : "New campaign"}</DialogTitle>
            <DialogDescription>
              {isSeo ? "Results come from Rankings and Content for the keywords you list."
                : "Each question is added to Monitored Queries so citation checks cover it."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Goal</Label><Input value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })}
              placeholder={isSeo ? "e.g. Rank page 1 for retirement planning searches" : "e.g. Get named when people ask for fee-only advisors"} /></div>
            <div><Label>{isSeo ? "Target keywords (one per line)" : "Target questions (one per line)"}</Label>
              <Textarea rows={4} value={form.targets} onChange={(e) => setForm({ ...form, targets: e.target.value })} /></div>
            <div><Label>Plan</Label><Textarea rows={3} value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}
              placeholder="Content to publish, pages to fix, where to get mentioned" /></div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Start</Label><Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
              <div><Label>End</Label><Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
              <div><Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as Status })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{(Object.keys(STATUS_LABEL) as Status[]).map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.is_private} onCheckedChange={(v) => setForm({ ...form, is_private: v })} />
              <Label className="flex items-center gap-1"><Lock className="h-3.5 w-3.5" /> Internal only (client won't see it)</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving || !form.name.trim()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DataCard>
  );
}
