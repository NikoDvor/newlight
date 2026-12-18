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
import { CheckCircle2, XCircle, HelpCircle, ClipboardCheck, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useIsGrowthStaff } from "@/components/growth/GrowthWorkPanel";

/**
 * NewLight website standards, per tracked page:
 *  - H1 present, exactly one, bold (read by nl-tracker.js on real visits)
 *  - copy reviewed ("every word intentional") — a review log per page
 *  - mobile speed target (70+) from the latest PageSpeed check
 */

interface PageRow {
  path: string; pageviews: number; sessions: number; form_submits: number; last_seen: string;
  h1_text: string | null; h1_bold: boolean | null; h1_count: number | null; h1_checked_at: string | null;
}
interface ReviewRow { id: string; path: string; reviewed_by_name: string; reviewed_at: string; notes: string | null; is_private: boolean }

const SPEED_TARGET = 70;
const sb = supabase as any;

function Check({ ok, label }: { ok: boolean | null; label: string }) {
  const Icon = ok === null ? HelpCircle : ok ? CheckCircle2 : XCircle;
  const color = ok === null ? "text-muted-foreground" : ok ? "text-emerald-400" : "text-red-400";
  return <span className={`inline-flex items-center gap-1 text-xs ${color}`}><Icon className="h-3.5 w-3.5" />{label}</span>;
}

export function WebsiteStandardsCard({ clientId }: { clientId: string }) {
  const isStaff = useIsGrowthStaff();
  const [pages, setPages] = useState<PageRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [mobileScore, setMobileScore] = useState<number | null | undefined>(undefined);
  const [reviewPath, setReviewPath] = useState<string | null>(null);
  const [historyPath, setHistoryPath] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", notes: "", is_private: false });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [p, r, s] = await Promise.all([
      sb.rpc("growth_site_pages", { _client_id: clientId, _days: 30 }),
      sb.from("website_page_reviews").select("*").eq("client_id", clientId).order("reviewed_at", { ascending: false }).limit(500),
      sb.from("website_speed_checks").select("performance_score").eq("client_id", clientId).eq("strategy", "mobile")
        .is("error", null).order("checked_at", { ascending: false }).limit(1),
    ]);
    setPages((p.data as PageRow[]) || []);
    setReviews((r.data as ReviewRow[]) || []);
    setMobileScore(s.data?.[0]?.performance_score ?? null);
  }, [clientId]);
  useEffect(() => { load(); }, [load]);

  const lastReview = (path: string) => reviews.find((r) => r.path === path);

  const saveReview = async () => {
    if (!reviewPath || !form.name.trim()) return;
    setSaving(true);
    const { error } = await sb.from("website_page_reviews").insert({
      client_id: clientId, path: reviewPath, reviewed_by_name: form.name.trim(),
      notes: form.notes.trim() || null, is_private: form.is_private,
    });
    setSaving(false);
    if (error) { toast({ title: "Couldn't save review", description: error.message, variant: "destructive" }); return; }
    setReviewPath(null);
    setForm((f) => ({ ...f, notes: "", is_private: false }));
    load();
  };

  const h1Ok = (p: PageRow) => (p.h1_count === null ? null : p.h1_count >= 1);
  const singleOk = (p: PageRow) => (p.h1_count === null ? null : p.h1_count === 1);
  const boldOk = (p: PageRow) => (p.h1_count === null || p.h1_count === 0 ? null : p.h1_bold);
  const passing = pages.filter((p) => h1Ok(p) && singleOk(p) && boldOk(p)).length;
  const reviewed = pages.filter((p) => lastReview(p.path)).length;

  return (
    <DataCard title="Website standards">
      <div className="grid grid-cols-3 gap-3 mb-4 text-sm">
        <div className="rounded-lg border p-3">
          <div className="text-muted-foreground text-xs">Bold H1 says who & what</div>
          <div className="text-lg font-semibold">{pages.length ? `${passing}/${pages.length}` : "—"}</div>
          <div className="text-xs text-muted-foreground">pages passing</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-muted-foreground text-xs">Copy reviewed</div>
          <div className="text-lg font-semibold">{pages.length ? `${reviewed}/${pages.length}` : "—"}</div>
          <div className="text-xs text-muted-foreground">every word intentional</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-muted-foreground text-xs">Mobile speed (target {SPEED_TARGET}+)</div>
          <div className={`text-lg font-semibold ${mobileScore == null ? "" : mobileScore >= SPEED_TARGET ? "text-emerald-400" : "text-red-400"}`}>
            {mobileScore == null ? "—" : mobileScore}
          </div>
          <div className="text-xs text-muted-foreground">latest PageSpeed check</div>
        </div>
      </div>

      {pages.length === 0 ? (
        <ExampleRows tone="light" className="py-2" note="No tracked pages in the last 30 days. Pages appear here once the NewLight snippet is live and the site gets visits:" rows={[{ primary: "/ (homepage)", secondary: "Booking button ✓ · phone ✓ · disclosures ✓", meta: "320 visits" }]} />
      ) : (
        <div className="divide-y">
          {pages.map((p) => {
            const rev = lastReview(p.path);
            return (
              <div key={p.path} className="py-3 flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm truncate">{p.path}</span>
                    <Badge variant="outline" className="text-[10px]">{Number(p.pageviews)} views</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground truncate max-w-xl">
                    {p.h1_text ? <>H1: <span className="text-foreground">{p.h1_text}</span></> : p.h1_count === null ? "H1 not read yet (waiting for a visit with the new tracker)" : "No H1 on this page"}
                  </div>
                  <div className="flex flex-wrap gap-3 mt-1">
                    <Check ok={h1Ok(p)} label="Has H1" />
                    <Check ok={singleOk(p)} label={p.h1_count && p.h1_count > 1 ? `${p.h1_count} H1s` : "One H1"} />
                    <Check ok={boldOk(p)} label="Bold" />
                    <Check ok={rev ? true : false} label={rev ? `Copy reviewed ${new Date(rev.reviewed_at).toLocaleDateString()} · ${rev.reviewed_by_name}` : "Copy not reviewed"} />
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  {reviews.some((r) => r.path === p.path) && (
                    <Button size="sm" variant="ghost" className="h-7" onClick={() => setHistoryPath(p.path)}>History</Button>
                  )}
                  {isStaff && (
                    <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => setReviewPath(p.path)}>
                      <ClipboardCheck className="h-3.5 w-3.5" /> Log review
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!reviewPath} onOpenChange={(o) => !o && setReviewPath(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log copy review</DialogTitle>
            <DialogDescription>
              <span className="font-mono">{reviewPath}</span> — every word on the page read and kept on purpose.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div><Label>Reviewed by</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" /></div>
            <div><Label>Notes</Label><Textarea rows={4} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="What changed, what was cut, what's still open" /></div>
            <div className="flex items-center gap-2">
              <Switch checked={form.is_private} onCheckedChange={(v) => setForm({ ...form, is_private: v })} />
              <Label className="flex items-center gap-1"><Lock className="h-3.5 w-3.5" /> Internal only (client won't see notes)</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReviewPath(null)}>Cancel</Button>
            <Button onClick={saveReview} disabled={saving || !form.name.trim()}>Save review</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!historyPath} onOpenChange={(o) => !o && setHistoryPath(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Review history</DialogTitle>
            <DialogDescription className="font-mono">{historyPath}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 max-h-96 overflow-y-auto">
            {reviews.filter((r) => r.path === historyPath).map((r) => (
              <div key={r.id} className="rounded-md border p-3 text-sm">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {new Date(r.reviewed_at).toLocaleString()} · {r.reviewed_by_name}
                  {r.is_private && <Badge variant="outline" className="text-[10px] gap-1"><Lock className="h-3 w-3" />Internal</Badge>}
                </div>
                {r.notes && <p className="mt-1 whitespace-pre-wrap">{r.notes}</p>}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </DataCard>
  );
}
