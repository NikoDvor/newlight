import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Strategy, STRATEGY_CATEGORY_LABEL, num } from "@/lib/growth";

/** Edit a LinkedIn post's strategy, account, compliance approval, publish time and results. */

const METRICS: { key: string; label: string }[] = [
  { key: "impressions", label: "Impressions" }, { key: "reach", label: "Members reached" },
  { key: "likes", label: "Reactions" }, { key: "comments", label: "Comments" },
  { key: "shares", label: "Reposts" }, { key: "saves", label: "Saves" },
  { key: "profile_views", label: "Profile views" }, { key: "dms", label: "DMs" },
  { key: "bookings", label: "Bookings" },
];

function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function PostResultsDialog({ post, open, onOpenChange, strategies, accounts, onSaved }: {
  post: any | null; open: boolean; onOpenChange: (o: boolean) => void;
  strategies: Strategy[]; accounts: any[]; onSaved: () => void;
}) {
  const [f, setF] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !post) return;
    const v: Record<string, string> = {
      strategy_id: post.strategy_id || "none", account_id: post.account_id || "none",
      published_at: toLocalInput(post.published_at), compliance_approved_by: post.compliance_approved_by || "",
    };
    METRICS.forEach(({ key }) => { v[key] = post[key] === null || post[key] === undefined ? "" : String(post[key]); });
    setF(v);
  }, [open, post]);

  if (!post) return null;
  const set = (k: string) => (val: string) => setF((p) => ({ ...p, [k]: val }));

  const save = async () => {
    setSaving(true);
    const approvedBy = f.compliance_approved_by.trim();
    const row: Record<string, unknown> = {
      strategy_id: f.strategy_id === "none" ? null : f.strategy_id,
      account_id: f.account_id === "none" ? null : f.account_id,
      published_at: f.published_at ? new Date(f.published_at).toISOString() : null,
      compliance_approved_by: approvedBy || null,
      compliance_approved_at: approvedBy ? (post.compliance_approved_at || new Date().toISOString()) : null,
    };
    if (approvedBy && post.approval_status !== "approved") row.approval_status = "approved";
    if (f.published_at && post.status !== "published") row.status = "published";
    METRICS.forEach(({ key }) => { row[key] = num(f[key]); });
    const { error } = await (supabase as any).from("social_posts").update(row).eq("id", post.id);
    setSaving(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    onOpenChange(false); onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Post details and results</DialogTitle>
          <DialogDescription className="line-clamp-2">{post.caption}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Strategy</Label>
              <Select value={f.strategy_id || "none"} onValueChange={set("strategy_id")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {strategies.map((s) => <SelectItem key={s.id} value={s.id}>{STRATEGY_CATEGORY_LABEL[s.category]} · {s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Posted from</Label>
              <Select value={f.account_id || "none"} onValueChange={set("account_id")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not set</SelectItem>
                  {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.handle || a.platform}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Client compliance approved by</Label>
            <Input value={f.compliance_approved_by || ""} onChange={(e) => set("compliance_approved_by")(e.target.value)} placeholder="Name and title (required before posting)" />
          </div>
          <div className="space-y-1.5">
            <Label>Posted at (your time)</Label>
            <Input type="datetime-local" value={f.published_at || ""} onChange={(e) => set("published_at")(e.target.value)} />
            <p className="text-[11px] text-muted-foreground">Used for the best day and time chart.</p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {METRICS.map(({ key, label }) => (
              <div key={key} className="space-y-1.5">
                <Label className="text-xs">{label}</Label>
                <Input type="number" min="0" value={f[key] || ""} onChange={(e) => set(key)(e.target.value)} />
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-1" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
