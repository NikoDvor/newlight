import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DataCard } from "@/components/DataCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExternalLink, FileImage, Globe, Image as ImageIcon, Pencil, Plus, ShieldCheck, Upload, Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Research, Strategy, STRATEGY_CATEGORY_LABEL, money, num, pct } from "@/lib/growth";
import { useIsGrowthStaff } from "./GrowthWorkPanel";

/**
 * Creative Vault (kind = ad_creative) and Landing Page Vault (kind = landing_page).
 * Items move idea → testing → winner → retired, carry their strategy and research,
 * and need client compliance approval before going live. Media goes to the private
 * growth-media bucket ({client_id}/...) or a Google Drive link.
 */

type Kind = "ad_creative" | "landing_page";
interface VaultItem {
  id: string; kind: Kind; platform: string | null; title: string; copy: string | null;
  media_path: string | null; drive_url: string | null; landing_url: string | null;
  strategy_id: string | null; research_id: string | null; campaign_id: string | null;
  status: "idea" | "testing" | "winner" | "retired";
  compliance_status: "not_submitted" | "pending" | "approved" | "changes_requested";
  compliance_approved_by: string | null; compliance_approved_at: string | null;
  impressions: number | null; clicks: number | null; spend: number | null; leads: number | null;
  conversions: number | null; visits: number | null; notes: string | null; created_at: string;
}

const STATUS_STYLE: Record<VaultItem["status"], string> = {
  idea: "text-muted-foreground", testing: "border-sky-500/40 text-sky-300",
  winner: "border-emerald-500/40 text-emerald-400", retired: "text-muted-foreground line-through",
};
const COMPLIANCE_LABEL: Record<VaultItem["compliance_status"], string> = {
  not_submitted: "Not submitted", pending: "Awaiting client compliance", approved: "Compliance approved", changes_requested: "Changes requested",
};
const PLATFORMS = ["LinkedIn", "Google", "Meta", "YouTube", "Other"];
const MAX_BYTES = 200 * 1024 * 1024;

export function VaultTab({ clientId, kind, strategies, research, campaigns }: {
  clientId: string; kind: Kind; strategies: Strategy[]; research: Research[]; campaigns: { id: string; campaign_name: string }[];
}) {
  const isStaff = useIsGrowthStaff();
  const [items, setItems] = useState<VaultItem[]>([]);
  const [filter, setFilter] = useState<string>("active");
  const [editing, setEditing] = useState<VaultItem | null>(null);
  const [open, setOpen] = useState(false);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [tracked, setTracked] = useState<Record<string, { views: number; forms: number }>>({});

  const load = useCallback(async () => {
    const { data } = await (supabase as any).from("growth_vault_items").select("*")
      .eq("client_id", clientId).eq("kind", kind).order("created_at", { ascending: false });
    const rows = (data as VaultItem[]) || [];
    setItems(rows);
    if (kind === "landing_page") {
      // Page views and form submits recorded by the NewLight tracker for this page's path.
      const entries = await Promise.all(rows.filter((r) => r.landing_url).map(async (r) => {
        let path = "/";
        try { path = new URL(r.landing_url!).pathname || "/"; } catch { return null; }
        const base = () => (supabase as any).from("website_events").select("id", { count: "exact", head: true })
          .eq("client_id", clientId).eq("path", path).gte("created_at", r.created_at);
        const [pv, fs] = await Promise.all([base().eq("event_type", "pageview"), base().eq("event_type", "form_submit")]);
        return [r.id, { views: pv.count ?? 0, forms: fs.count ?? 0 }] as const;
      }));
      setTracked(Object.fromEntries(entries.filter(Boolean) as any));
    }
    const paths = rows.map((r) => r.media_path).filter(Boolean) as string[];
    if (paths.length) {
      const { data: signed } = await supabase.storage.from("growth-media").createSignedUrls(paths, 3600);
      const map: Record<string, string> = {};
      (signed || []).forEach((s: any) => { if (s.path && s.signedUrl) map[s.path] = s.signedUrl; });
      setMediaUrls(map);
    }
  }, [clientId, kind]);
  useEffect(() => { load(); }, [load]);

  const strategyName = (id: string | null) => strategies.find((s) => s.id === id)?.name;
  const visible = useMemo(() => items.filter((i) => filter === "all" ? true : filter === "active" ? i.status !== "retired" : i.status === filter), [items, filter]);
  const label = kind === "ad_creative" ? "Creative Vault" : "Landing Page Vault";

  return (
    <DataCard
      title={label}
      action={
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="h-7 w-[120px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="testing">Testing</SelectItem>
              <SelectItem value="winner">Winners</SelectItem>
              <SelectItem value="retired">Retired</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
          {isStaff && <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-3.5 w-3.5" />Add</Button>}
        </div>
      }
    >
      {visible.length === 0 ? (
        <ExampleRows tone="light" className="py-2" note={kind === "ad_creative" ? "No ad creatives yet. Add the pictures, videos and copy you'll test:" : "No landing pages yet. Add each version you'll test:"}
          rows={kind === "ad_creative" ? [{ primary: "Retirement review · square image", secondary: "Headline A · Meta", meta: "Testing" }] : [{ primary: "/retirement-review (version A)", secondary: "Form + booking calendar", meta: "Live" }]} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((i) => {
            const url = i.media_path ? mediaUrls[i.media_path] : null;
            const isVideo = !!i.media_path && /\.(mp4|mov|webm|m4v)$/i.test(i.media_path);
            return (
              <div key={i.id} className="rounded-xl border border-border overflow-hidden flex flex-col">
                {kind === "ad_creative" && (
                  <div className="aspect-video bg-secondary flex items-center justify-center">
                    {url ? (isVideo ? <video src={url} controls className="h-full w-full object-cover" /> : <img src={url} alt={i.title} className="h-full w-full object-cover" />)
                      : i.drive_url ? <a href={i.drive_url} target="_blank" rel="noreferrer" className="text-xs text-primary flex items-center gap-1"><ExternalLink className="h-3.5 w-3.5" />Open in Google Drive</a>
                      : <ImageIcon className="h-6 w-6 text-muted-foreground opacity-50" />}
                  </div>
                )}
                <div className="p-3 space-y-2 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{i.title}</p>
                    <Badge variant="outline" className={`text-[10px] capitalize ${STATUS_STYLE[i.status]}`}>{i.status}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {i.platform && <Badge variant="outline" className="text-[10px]">{i.platform}</Badge>}
                    {strategyName(i.strategy_id) && <Badge variant="outline" className="text-[10px]">{strategyName(i.strategy_id)}</Badge>}
                    <Badge variant="outline" className={`text-[10px] gap-1 ${i.compliance_status === "approved" ? "border-emerald-500/40 text-emerald-400" : i.compliance_status === "changes_requested" ? "border-red-500/40 text-red-400" : ""}`}>
                      <ShieldCheck className="h-2.5 w-2.5" />{COMPLIANCE_LABEL[i.compliance_status]}
                    </Badge>
                  </div>
                  {i.landing_url && <a href={i.landing_url} target="_blank" rel="noreferrer" className="text-xs text-primary truncate flex items-center gap-1"><ExternalLink className="h-3 w-3 shrink-0" />{i.landing_url}</a>}
                  {i.copy && <p className="text-xs text-muted-foreground line-clamp-3 whitespace-pre-wrap">{i.copy}</p>}
                  {kind === "landing_page" && tracked[i.id] && (
                    <p className="text-[11px] text-muted-foreground">
                      Tracker since added: <span className="text-foreground font-medium">{tracked[i.id].views.toLocaleString()}</span> page views · <span className="text-foreground font-medium">{tracked[i.id].forms}</span> form submits
                      {tracked[i.id].views > 0 && <> · {((tracked[i.id].forms / tracked[i.id].views) * 100).toFixed(1)}%</>}
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-2 text-center mt-auto pt-2">
                    {kind === "ad_creative" ? (
                      <>
                        <Metric label="CTR" value={pct(i.clicks, i.impressions)} />
                        <Metric label="Leads" value={i.leads ?? "—"} />
                        <Metric label="Cost / lead" value={i.spend && i.leads ? money(i.spend / i.leads) : "—"} />
                      </>
                    ) : (
                      <>
                        <Metric label="Visits" value={i.visits ?? "—"} />
                        <Metric label="Conversions" value={i.conversions ?? "—"} />
                        <Metric label="Conv. rate" value={pct(i.conversions, i.visits)} />
                      </>
                    )}
                  </div>
                  {isStaff && <Button size="sm" variant="outline" className="h-7 gap-1 w-full mt-1" onClick={() => { setEditing(i); setOpen(true); }}><Pencil className="h-3 w-3" />Edit / log results</Button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {isStaff && (
        <VaultDialog open={open} onOpenChange={setOpen} clientId={clientId} kind={kind} editing={editing}
          strategies={strategies} research={research} campaigns={campaigns} onSaved={load} />
      )}
    </DataCard>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md bg-secondary/60 py-1.5">
      <p className="text-[9px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="text-xs font-semibold tabular-nums">{value}</p>
    </div>
  );
}

const NUM_FIELDS: Record<Kind, { key: keyof VaultItem; label: string }[]> = {
  ad_creative: [
    { key: "impressions", label: "Impressions" }, { key: "clicks", label: "Clicks" },
    { key: "spend", label: "Spend ($)" }, { key: "leads", label: "Leads" },
  ],
  landing_page: [
    { key: "visits", label: "Visits" }, { key: "conversions", label: "Conversions" },
  ],
};

function VaultDialog({ open, onOpenChange, clientId, kind, editing, strategies, research, campaigns, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; clientId: string; kind: Kind; editing: VaultItem | null;
  strategies: Strategy[]; research: Research[]; campaigns: { id: string; campaign_name: string }[]; onSaved: () => void;
}) {
  const [f, setF] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setF({
      title: editing?.title || "", platform: editing?.platform || (kind === "ad_creative" ? "LinkedIn" : ""),
      copy: editing?.copy || "", drive_url: editing?.drive_url || "", landing_url: editing?.landing_url || "",
      strategy_id: editing?.strategy_id || "none", research_id: editing?.research_id || "none", campaign_id: editing?.campaign_id || "none",
      status: editing?.status || "idea", compliance_status: editing?.compliance_status || "not_submitted",
      compliance_approved_by: editing?.compliance_approved_by || "", notes: editing?.notes || "",
      impressions: editing?.impressions?.toString() ?? "", clicks: editing?.clicks?.toString() ?? "",
      spend: editing?.spend?.toString() ?? "", leads: editing?.leads?.toString() ?? "",
      visits: editing?.visits?.toString() ?? "", conversions: editing?.conversions?.toString() ?? "",
    });
  }, [open, editing, kind]);

  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const goingLive = f.status === "testing" || f.status === "winner";
  const complianceBlocked = goingLive && f.compliance_status !== "approved";

  const save = async () => {
    if (!f.title?.trim()) return;
    if (complianceBlocked) { toast({ title: "Needs client compliance approval", description: "Set compliance to Approved (with who approved it) before testing or marking a winner.", variant: "destructive" }); return; }
    if (f.compliance_status === "approved" && !f.compliance_approved_by.trim()) { toast({ title: "Who approved it?", description: "Add the client's compliance approver's name.", variant: "destructive" }); return; }
    if (file && file.size > MAX_BYTES) { toast({ title: "File too large", description: "Max 200 MB. Use a Google Drive link for bigger files.", variant: "destructive" }); return; }
    setSaving(true);
    let media_path = editing?.media_path ?? null;
    if (file) {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${clientId}/${crypto.randomUUID()}-${safe}`;
      const { error: upErr } = await supabase.storage.from("growth-media").upload(path, file, { upsert: false, contentType: file.type || undefined });
      if (upErr) { setSaving(false); toast({ title: "Upload failed", description: upErr.message, variant: "destructive" }); return; }
      media_path = path;
    }
    const wasApproved = editing?.compliance_status === "approved";
    const row: Record<string, unknown> = {
      title: f.title.trim(), platform: f.platform || null, copy: f.copy.trim() || null,
      drive_url: f.drive_url.trim() || null, landing_url: f.landing_url.trim() || null, media_path,
      strategy_id: f.strategy_id === "none" ? null : f.strategy_id, research_id: f.research_id === "none" ? null : f.research_id,
      campaign_id: f.campaign_id === "none" ? null : f.campaign_id,
      status: f.status, compliance_status: f.compliance_status,
      compliance_approved_by: f.compliance_status === "approved" ? f.compliance_approved_by.trim() : null,
      compliance_approved_at: f.compliance_status === "approved" ? (wasApproved ? editing?.compliance_approved_at : new Date().toISOString()) : null,
      notes: f.notes.trim() || null,
    };
    NUM_FIELDS[kind].forEach(({ key }) => { row[key] = num(f[key as string]); });
    const q = editing
      ? (supabase as any).from("growth_vault_items").update(row).eq("id", editing.id)
      : (supabase as any).from("growth_vault_items").insert({ ...row, client_id: clientId, kind });
    const { error } = await q;
    setSaving(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    onOpenChange(false); onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit" : "Add"} {kind === "ad_creative" ? "ad creative" : "landing page"}</DialogTitle>
          <DialogDescription>{kind === "ad_creative" ? "Picture or video, copy, strategy and research." : "A landing page version to test."}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>Name *</Label><Input value={f.title || ""} onChange={(e) => set("title")(e.target.value)} /></div>
          {kind === "ad_creative" && (
            <div className="space-y-1.5">
              <Label>Platform</Label>
              <Select value={f.platform || "LinkedIn"} onValueChange={set("platform")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PLATFORMS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {kind === "landing_page" && (
            <div className="space-y-1.5"><Label>Page URL</Label><Input value={f.landing_url || ""} onChange={(e) => set("landing_url")(e.target.value)} placeholder="https://…" /></div>
          )}
          <div className="space-y-1.5"><Label>{kind === "ad_creative" ? "Ad copy" : "Headline and key copy"}</Label><Textarea value={f.copy || ""} onChange={(e) => set("copy")(e.target.value)} className="min-h-[80px]" /></div>
          {kind === "ad_creative" && (
            <>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5"><Upload className="h-3.5 w-3.5" />Picture or video (max 200 MB)</Label>
                <Input type="file" accept="image/*,video/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                {editing?.media_path && !file && <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Video className="h-3 w-3" />A file is already uploaded; choose one to replace it.</p>}
              </div>
              <div className="space-y-1.5"><Label>Or Google Drive link</Label><Input value={f.drive_url || ""} onChange={(e) => set("drive_url")(e.target.value)} placeholder="https://drive.google.com/…" /></div>
              <div className="space-y-1.5"><Label>Landing page URL</Label><Input value={f.landing_url || ""} onChange={(e) => set("landing_url")(e.target.value)} placeholder="Where the ad sends people" /></div>
            </>
          )}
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
              <Label>Research</Label>
              <Select value={f.research_id || "none"} onValueChange={set("research_id")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {research.map((r) => <SelectItem key={r.id} value={r.id}>{r.title}{r.status === "draft" ? " (draft)" : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {kind === "ad_creative" && (
            <div className="space-y-1.5">
              <Label>Campaign</Label>
              <Select value={f.campaign_id || "none"} onValueChange={set("campaign_id")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {campaigns.map((c) => <SelectItem key={c.id} value={c.id}>{c.campaign_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={f.status || "idea"} onValueChange={set("status")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="idea">Idea</SelectItem>
                  <SelectItem value="testing">Testing</SelectItem>
                  <SelectItem value="winner">Winner</SelectItem>
                  <SelectItem value="retired">Retired</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Client compliance</Label>
              <Select value={f.compliance_status || "not_submitted"} onValueChange={set("compliance_status")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(COMPLIANCE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {f.compliance_status === "approved" && (
            <div className="space-y-1.5"><Label>Approved by (client compliance) *</Label><Input value={f.compliance_approved_by || ""} onChange={(e) => set("compliance_approved_by")(e.target.value)} placeholder="Name and title" /></div>
          )}
          {complianceBlocked && <p className="text-xs text-amber-300">Testing and winners need client compliance approval first.</p>}
          <div className="grid grid-cols-2 gap-3">
            {NUM_FIELDS[kind].map(({ key, label }) => (
              <div key={key as string} className="space-y-1.5"><Label>{label}</Label><Input type="number" min="0" step="any" value={f[key as string] || ""} onChange={(e) => set(key as string)(e.target.value)} /></div>
            ))}
          </div>
          <div className="space-y-1.5"><Label>Notes</Label><Textarea value={f.notes || ""} onChange={(e) => set("notes")(e.target.value)} className="min-h-[50px]" /></div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-1" onClick={save} disabled={saving || !f.title?.trim()}>{saving ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
