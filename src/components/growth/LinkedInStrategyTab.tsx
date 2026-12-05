import { useMemo, useState } from "react";
import { DataCard } from "@/components/DataCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Clock, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Strategy, StrategyCategory, STRATEGY_CATEGORY_HINT, STRATEGY_CATEGORY_LABEL } from "@/lib/growth";
import { useIsGrowthStaff } from "./GrowthWorkPanel";

/**
 * LinkedIn strategy view: the strategy library, results per strategy (each category judged
 * on its own goal), and best day/time to post from logged results.
 */

const CATS: StrategyCategory[] = ["client_acquisition", "engagement", "viewership"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SLOTS = [
  { label: "Early (before 9)", from: 0, to: 9 },
  { label: "Morning (9–12)", from: 9, to: 12 },
  { label: "Afternoon (12–3)", from: 12, to: 15 },
  { label: "Late (3–6)", from: 15, to: 18 },
  { label: "Evening (after 6)", from: 18, to: 24 },
];
const n = (v: unknown) => Number(v) || 0;
const engagementOf = (p: any) => n(p.likes) + n(p.comments) + n(p.shares) + n(p.saves);
const viewsOf = (p: any) => n(p.impressions) || n(p.reach);

export function LinkedInStrategyTab({ clientId, posts, strategies, onStrategiesChange }: {
  clientId: string; posts: any[]; strategies: Strategy[]; onStrategiesChange: () => void;
}) {
  const isStaff = useIsGrowthStaff();
  const [open, setOpen] = useState(false);
  const published = posts.filter((p) => p.published_at);

  const rows = useMemo(() => strategies.map((s) => {
    const ps = published.filter((p) => p.strategy_id === s.id);
    const views = ps.reduce((t, p) => t + viewsOf(p), 0);
    const eng = ps.reduce((t, p) => t + engagementOf(p), 0);
    const dms = ps.reduce((t, p) => t + n(p.dms), 0);
    const bookings = ps.reduce((t, p) => t + n(p.bookings), 0);
    return {
      s, count: ps.length,
      avgViews: ps.length ? Math.round(views / ps.length) : null,
      engRate: views ? (eng / views) * 100 : null,
      dms, bookings,
    };
  }), [strategies, published]);

  // goal metric per category, to rank strategies within their category
  const score = (r: (typeof rows)[number]) =>
    r.s.category === "client_acquisition" ? r.dms + r.bookings * 3 : r.s.category === "engagement" ? (r.engRate ?? 0) : (r.avgViews ?? 0);

  const heat = useMemo(() => {
    const cells: Record<string, { posts: number; eng: number; views: number }> = {};
    published.forEach((p) => {
      const d = new Date(p.published_at);
      const slot = SLOTS.findIndex((sl) => d.getHours() >= sl.from && d.getHours() < sl.to);
      const key = `${d.getDay()}-${slot}`;
      const c = cells[key] || { posts: 0, eng: 0, views: 0 };
      c.posts += 1; c.eng += engagementOf(p); c.views += viewsOf(p);
      cells[key] = c;
    });
    const rates = Object.values(cells).filter((c) => c.views > 0).map((c) => c.eng / c.views);
    return { cells, max: rates.length ? Math.max(...rates) : 0 };
  }, [published]);

  const enoughData = published.length >= 8;

  return (
    <div className="space-y-4">
      {CATS.map((cat) => {
        const catRows = rows.filter((r) => r.s.category === cat).sort((a, b) => score(b) - score(a));
        const leader = catRows.find((r) => r.count >= 3);
        return (
          <DataCard
            key={cat}
            title={`${STRATEGY_CATEGORY_LABEL[cat]} · ${STRATEGY_CATEGORY_HINT[cat].toLowerCase()}`}
            action={isStaff && cat === "client_acquisition" ? <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => setOpen(true)}><Plus className="h-3.5 w-3.5" />Strategy</Button> : undefined}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="text-left font-medium py-2">Strategy</th>
                    <th className="text-right font-medium py-2">Posts</th>
                    <th className="text-right font-medium py-2">Avg views</th>
                    <th className="text-right font-medium py-2">Engagement</th>
                    <th className="text-right font-medium py-2">DMs</th>
                    <th className="text-right font-medium py-2">Bookings</th>
                  </tr>
                </thead>
                <tbody>
                  {catRows.map((r) => (
                    <tr key={r.s.id} className="border-b border-border last:border-0 align-top">
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium">{r.s.name}</span>
                          {leader?.s.id === r.s.id && <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-400">Leading</Badge>}
                          {r.s.client_id && <Badge variant="outline" className="text-[10px]">This client</Badge>}
                        </div>
                        {r.s.playbook && <p className="text-[11px] text-muted-foreground mt-0.5 max-w-xl">{r.s.playbook}</p>}
                      </td>
                      <td className="py-2 text-right tabular-nums">{r.count}</td>
                      <td className="py-2 text-right tabular-nums">{r.avgViews?.toLocaleString() ?? "—"}</td>
                      <td className="py-2 text-right tabular-nums">{r.engRate !== null ? `${r.engRate.toFixed(1)}%` : "—"}</td>
                      <td className="py-2 text-right tabular-nums">{r.count ? r.dms : "—"}</td>
                      <td className="py-2 text-right tabular-nums">{r.count ? r.bookings : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">"Leading" needs at least 3 posts. Judge a strategy over about 8 weeks, not one post.</p>
          </DataCard>
        );
      })}

      <DataCard title="Best day and time to post">
        {!enoughData ? (
          <div className="py-4 text-sm text-muted-foreground flex items-start gap-2">
            <Clock className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              Until there are at least 8 posts with results, start with <span className="text-foreground font-medium">Tuesday to Thursday, about 8:30–10am or 1–2pm in the audience's time zone</span>, and avoid weekends.
              {published.length > 0 && ` (${published.length} logged so far.)`}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="text-xs">
              <thead>
                <tr><th />{DAYS.map((d) => <th key={d} className="px-2 py-1 font-medium text-muted-foreground">{d}</th>)}</tr>
              </thead>
              <tbody>
                {SLOTS.map((sl, si) => (
                  <tr key={sl.label}>
                    <td className="pr-3 py-1 text-muted-foreground whitespace-nowrap">{sl.label}</td>
                    {DAYS.map((_, di) => {
                      const c = heat.cells[`${di}-${si}`];
                      const rate = c && c.views ? c.eng / c.views : 0;
                      const alpha = heat.max ? 0.1 + 0.8 * (rate / heat.max) : 0;
                      return (
                        <td key={di} className="p-0.5">
                          <div className="h-9 w-12 rounded-md flex flex-col items-center justify-center"
                            style={{ background: c ? `hsl(var(--primary) / ${alpha.toFixed(2)})` : "hsl(var(--secondary))" }}
                            title={c ? `${c.posts} posts · ${(rate * 100).toFixed(1)}% engagement` : "No posts"}>
                            {c && <span className="font-semibold tabular-nums">{(rate * 100).toFixed(1)}%</span>}
                            {c && <span className="text-[9px] text-muted-foreground">{c.posts}</span>}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-muted-foreground mt-2">Engagement rate by day and time posted (your time zone). Small number = posts in that slot.</p>
          </div>
        )}
      </DataCard>

      {isStaff && <StrategyDialog open={open} onOpenChange={setOpen} clientId={clientId} onSaved={onStrategiesChange} />}
    </div>
  );
}

function StrategyDialog({ open, onOpenChange, clientId, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; clientId: string; onSaved: () => void;
}) {
  const [category, setCategory] = useState<StrategyCategory>("client_acquisition");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [playbook, setPlaybook] = useState("");
  const [scope, setScope] = useState<"client" | "all">("client");

  const save = async () => {
    if (!name.trim()) return;
    const { error } = await (supabase as any).from("growth_strategies").insert({
      client_id: scope === "client" ? clientId : null, category, name: name.trim(),
      description: description.trim() || null, playbook: playbook.trim() || null,
    });
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    setName(""); setDescription(""); setPlaybook("");
    onOpenChange(false); onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New strategy</DialogTitle>
          <DialogDescription>Every post is tagged with one strategy so results can be compared.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as StrategyCategory)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATS.map((c) => <SelectItem key={c} value={c}>{STRATEGY_CATEGORY_LABEL[c]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Available to</Label>
              <Select value={scope} onValueChange={(v) => setScope(v as "client" | "all")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="client">This client</SelectItem>
                  <SelectItem value="all">All clients</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5"><Label>Name *</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Description</Label><Input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Playbook</Label><Textarea value={playbook} onChange={(e) => setPlaybook(e.target.value)} className="min-h-[80px]" placeholder="How to write a post with this strategy" /></div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-1" onClick={save} disabled={!name.trim()}>Save</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
