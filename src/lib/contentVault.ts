/**
 * Content Vault (Dec 17 2026, Niko): every piece of client-facing content (posts, articles, pages, ad copy, landing
 * pages, emails/automations, forms, videos, images, designs) moves through one approval line:
 *
 *   Fix ← failed the compliance check (shows why) or the firm asked for changes
 *   Pending → not checked yet (or changed since it was checked): press Scan
 *   Checked ✓ → passed the compliance check (rules + AI, or a manual check for video/images): sent to the firm
 *   Firm approved → the firm approved it: waiting on NewLight's final approval (Jordan)
 *   Approved ✓✓ → final approval given: good to go
 *
 * Stored on the existing rows (svc_records.data / svc_assets.meta: `compliance` and `final_*` keys), no new tables.
 * stageOf / contentText / needsManualCheck are pure (tested in src/test/contentVault.test.ts).
 */
import { contentHash } from "@/lib/compliance/scan";

export type VaultStage = "fix" | "pending" | "checked" | "firm_approved" | "approved";
export const STAGES: { k: VaultStage; l: string; blurb: string }[] = [
  { k: "fix", l: "Fix", blurb: "Failed the compliance check or the firm asked for changes" },
  { k: "pending", l: "Pending check", blurb: "Not checked yet, or changed since the last check" },
  { k: "checked", l: "Checked ✓", blurb: "Passed the compliance check · waiting on the firm" },
  { k: "firm_approved", l: "Firm approved", blurb: "Waiting on NewLight's final approval" },
  { k: "approved", l: "Approved ✓✓", blurb: "Final approval given · good to go" },
];

/** Record kinds that go out to the public (and so belong in the vault). */
export const CONTENT_KINDS = ["post", "article", "page", "caption", "ad_copy", "campaign", "landing_page", "lp_form", "automation", "booking_form", "change", "ai_gap"];
/** Statuses that mean "going out": only allowed after the final approval (see studioData.assertPublishable). */
export const PUBLISH_STATUSES = ["scheduled", "published", "live"];
const SKIP_KEYS = new Set(["compliance", "review_note", "reviewed_by", "reviewed_at", "final_approved_at", "final_approved_by", "final_approved_name", "final_note", "final_hash", "ai_draft"]);

export interface VaultCompliance {
  verdict: "blocked" | "needs_fixes" | "review" | "clear" | "manual_pass" | "manual_fail";
  hash: string; checked_at: string; checked_by?: string | null; checked_name?: string | null;
  manual?: boolean; note?: string | null;
  hits?: { sev: string; label: string; text?: string; fix?: string }[];
  ai?: { severity: string; label: string; quote?: string; fix?: string }[] | null;
  url?: string | null;
}
export interface VaultItem {
  id: string; source: "record" | "asset"; client_id: string; module: string; kind: string;
  title: string; status: string; url: string | null; text: string; media: boolean;
  meta: Record<string, any>; created_at: string; updated_at: string; mime?: string | null; storage_path?: string | null;
}

const PASS = new Set(["clear", "review", "manual_pass"]);

/** The text the checker reads: title + every text field (records) or name + caption/copy/note (assets). */
export function contentText(o: { title: string; data?: Record<string, any> | null; note?: string | null }): string {
  const parts = [o.title];
  for (const [k, v] of Object.entries(o.data || {})) {
    if (SKIP_KEYS.has(k)) continue;
    if (typeof v === "string" && v.trim().length > 2 && !/^https?:\/\//i.test(v.trim())) parts.push(v.trim());
    if (Array.isArray(v)) v.forEach((x) => { if (typeof x === "string" && x.trim().length > 2 && !/^https?:\/\//i.test(x)) parts.push(x.trim()); });
  }
  if (o.note) parts.push(o.note);
  return parts.filter(Boolean).join("\n");
}

/** Video, image, audio and design files can't be read automatically: someone checks them by hand. */
export const needsManualCheck = (i: Pick<VaultItem, "media" | "text" | "url">) => i.media && !i.url && i.text.trim().split(/\s+/).length < 8;

export function stageOf(i: Pick<VaultItem, "status" | "meta" | "text">): VaultStage {
  const m = i.meta || {};
  // Edited after the final approval → back to Pending (needs a new check and approval).
  if (m.final_approved_at && !(m.final_hash && m.final_hash !== contentHash(i.text))) return "approved";
  if (i.status === "changes") return "fix";
  const c = m.compliance as VaultCompliance | undefined;
  if (!c) return "pending";
  if (!c.manual && c.hash && c.hash !== contentHash(i.text)) return "pending"; // edited since the check
  if (!PASS.has(c.verdict)) return "fix";
  const firmOk = (i.status === "approved" || ["scheduled", "published", "live"].includes(i.status)) && !!(m.reviewed_at);
  return firmOk ? "firm_approved" : "checked";
}

/** Why it's in Fix, in plain words. */
export function fixReasons(i: Pick<VaultItem, "status" | "meta">): string[] {
  const m = i.meta || {};
  const out: string[] = [];
  if (i.status === "changes") out.push(`The firm asked for changes${m.review_note ? `: "${m.review_note}"` : ""}`);
  const c = m.compliance as VaultCompliance | undefined;
  if (c && !PASS.has(c.verdict)) {
    if (c.manual) out.push(`Failed the manual check${c.note ? `: ${c.note}` : ""}`);
    (c.hits || []).filter((h) => h.sev !== "review").slice(0, 6).forEach((h) => out.push(`${h.sev === "block" ? "Not allowed" : "Needs disclosure/proof"}: ${h.label}${h.text ? ` ("${h.text}")` : ""}${h.fix ? `. ${h.fix}` : ""}`));
    (c.ai || []).filter((a) => a.severity !== "review").slice(0, 4).forEach((a) => out.push(`AI: ${a.label}${a.quote ? ` ("${a.quote}")` : ""}${a.fix ? `. ${a.fix}` : ""}`));
  }
  return out;
}

/** Monthly deliverable targets Jordan sets per client (svc_client_plan.deliverables; blank by default). */
export interface Deliverable { module: string; kind: string; per_month: number; label?: string }
export const DELIVERABLE_KINDS: { k: string; l: string }[] = [
  { k: "post", l: "Social posts" }, { k: "article", l: "SEO articles" }, { k: "page", l: "Website pages" }, { k: "ad_copy", l: "Ads" },
  { k: "campaign", l: "Campaigns" }, { k: "landing_page", l: "Landing pages" }, { k: "automation", l: "Emails / automations" },
  { k: "video", l: "Videos" }, { k: "image", l: "Images / graphics" }, { k: "caption", l: "Captions" },
];
/** Done this month = content of that module and kind that got its final approval in the month. */
export function deliverableProgress(targets: Deliverable[], items: Pick<VaultItem, "module" | "kind" | "meta">[], month: string) {
  return targets.map((t) => {
    const done = items.filter((i) => i.module === t.module && i.kind === t.kind && typeof i.meta?.final_approved_at === "string" && i.meta.final_approved_at.slice(0, 7) === month).length;
    return { ...t, done, behind: done < t.per_month };
  });
}
