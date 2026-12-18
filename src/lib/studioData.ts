// Growth Studio data (Dec 17 2026): reads and writes for the vault (svc_assets + the private 'svc-vault' bucket),
// trackers (svc_records) and platform connections (svc_connections). Inside a firm account the account scope adds
// the firm's id and RLS decides what the firm may change (svc_can_collab: modules set to collaborate).
import { supabase } from "@/integrations/supabase/client";
import { kindOf, vaultPath } from "@/lib/studio";
import { CONTENT_KINDS, PUBLISH_STATUSES, contentText } from "@/lib/contentVault";
import { contentHash } from "@/lib/compliance/scan";

const db = supabase as any;
export const BUCKET = "svc-vault";

export interface Asset {
  id: string; client_id: string; module: string; folder: string; kind: string; name: string; storage_path: string | null; url: string | null;
  mime: string | null; size_bytes: number | null; duration_s: number | null; width: number | null; height: number | null; tags: string[];
  version: number; parent_id: string | null; status: string; note: string | null; meta: any; client_visible: boolean; uploaded_by: string | null; created_at: string; updated_at: string;
}
export interface Rec {
  id: string; client_id: string; module: string; kind: string; title: string; status: string; data: Record<string, any>;
  scheduled_at: string | null; due_on: string | null; position: number; assigned_to: string | null; client_visible: boolean; created_at: string; updated_at: string;
}
export interface Connection { id: string; client_id: string; platform: string; handle: string | null; url: string | null; status: string; connected_at: string | null; note: string | null; updated_at: string }

const must = <T,>(r: { data: T; error: any }) => { if (r.error) throw new Error(r.error.message); return r.data; };

// ── Vault ──
export async function listAssets(clientId: string, module: string): Promise<Asset[]> {
  return must(await db.from("svc_assets").select("*").eq("client_id", clientId).eq("module", module).order("created_at", { ascending: false }).limit(1000)) || [];
}
export async function uploadAsset(o: { clientId: string; module: string; folder: string; file: File | Blob; name: string; parentId?: string | null; version?: number; meta?: any; tags?: string[] }): Promise<Asset> {
  const mime = (o.file as File).type || "application/octet-stream";
  const path = vaultPath(o.clientId, o.module, o.folder, o.name);
  const up = await supabase.storage.from(BUCKET).upload(path, o.file, { contentType: mime, upsert: false });
  if (up.error) throw new Error(up.error.message);
  const dims = await mediaInfo(o.file, mime).catch(() => ({}));
  return must(await db.from("svc_assets").insert({
    client_id: o.clientId, module: o.module, folder: o.folder, kind: kindOf(mime), name: o.name, storage_path: path, mime,
    size_bytes: (o.file as File).size ?? null, parent_id: o.parentId || null, version: o.version || 1, meta: o.meta || {}, tags: o.tags || [], ...dims,
  }).select("*").single());
}
export async function addLink(o: { clientId: string; module: string; folder: string; name: string; url: string }): Promise<Asset> {
  return must(await db.from("svc_assets").insert({ client_id: o.clientId, module: o.module, folder: o.folder, kind: /figma|canva/.test(o.url) ? "design" : "page", name: o.name, url: o.url }).select("*").single());
}
export async function updateAsset(id: string, patch: Partial<Asset>) {
  must(await db.from("svc_assets").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id));
}
export async function deleteAsset(a: Asset) {
  if (a.storage_path) await supabase.storage.from(BUCKET).remove([a.storage_path]);
  must(await db.from("svc_assets").delete().eq("id", a.id));
}
const urlCache = new Map<string, { url: string; at: number }>();
export async function fileUrl(a: Pick<Asset, "storage_path" | "url">, download?: string): Promise<string | null> {
  if (!a.storage_path) return a.url;
  const key = a.storage_path + (download || "");
  const hit = urlCache.get(key);
  if (hit && Date.now() - hit.at < 50 * 60 * 1000) return hit.url;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(a.storage_path, 3600, download ? { download } : undefined);
  if (error) return null;
  urlCache.set(key, { url: data.signedUrl, at: Date.now() });
  return data.signedUrl;
}
/** Width, height and duration of an image or video, read in the browser. */
function mediaInfo(file: Blob, mime: string): Promise<{ width?: number; height?: number; duration_s?: number }> {
  if (typeof window === "undefined") return Promise.resolve({});
  const url = URL.createObjectURL(file);
  return new Promise((res) => {
    const done = (v: any) => { URL.revokeObjectURL(url); res(v); };
    if (mime.startsWith("image/")) { const i = new Image(); i.onload = () => done({ width: i.naturalWidth, height: i.naturalHeight }); i.onerror = () => done({}); i.src = url; }
    else if (mime.startsWith("video/") || mime.startsWith("audio/")) {
      const v = document.createElement(mime.startsWith("video/") ? "video" : "audio") as HTMLVideoElement; v.preload = "metadata";
      v.onloadedmetadata = () => done({ width: (v as any).videoWidth || undefined, height: (v as any).videoHeight || undefined, duration_s: Number.isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : undefined });
      v.onerror = () => done({}); v.src = url;
    } else done({});
    setTimeout(() => done({}), 8000);
  });
}

// ── Records ──
export async function listRecords(clientId: string, module: string, kind: string): Promise<Rec[]> {
  return must(await db.from("svc_records").select("*").eq("client_id", clientId).eq("module", module).eq("kind", kind).order("position").order("created_at", { ascending: false }).limit(2000)) || [];
}
export async function saveRecord(id: string | null, row: Partial<Rec> & { client_id: string; module: string; kind: string }): Promise<Rec> {
  await assertPublishable(id, row);
  const body = { ...row, updated_at: new Date().toISOString() };
  return id ? must(await db.from("svc_records").update(body).eq("id", id).select("*").single()) : must(await db.from("svc_records").insert(body).select("*").single());
}
/**
 * Dec 18 2026 publish gate: client-facing content can't be marked scheduled, published or live until it has passed
 * the compliance check, the firm approved it, and NewLight gave the final approval in the Content Vault, and it
 * hasn't been edited since. The database enforces the final-approval part too (svc_records_publish_gate).
 */
export async function assertPublishable(id: string | null, row: Partial<Rec> & { kind: string }) {
  if (!row.status || !PUBLISH_STATUSES.includes(row.status) || !CONTENT_KINDS.includes(row.kind)) return;
  let cur: any = null;
  if (id) cur = must(await db.from("svc_records").select("title, status, data").eq("id", id).single());
  if (cur && cur.status === row.status && !row.data && !row.title) return; // unchanged
  const data = (row.data ?? cur?.data ?? {}) as Record<string, any>;
  const title = (row.title ?? cur?.title ?? "") as string;
  if (!data.final_approved_at) throw new Error("Not approved yet: it needs NewLight's final approval in the Content Vault before it can be scheduled or published.");
  if (data.final_hash && data.final_hash !== contentHash(contentText({ title, data }))) throw new Error("This was edited after it was approved. Scan it again and get it re-approved in the Content Vault before publishing.");
}
export async function deleteRecord(id: string) { must(await db.from("svc_records").delete().eq("id", id)); }

/** A client approves or asks for changes on a file or record (needs approve or collaborate access). */
export async function review(kind: "asset" | "record", id: string, decision: "approved" | "changes", note?: string) {
  must(await db.rpc("svc_client_review", { p_kind: kind, p_id: id, p_decision: decision, p_note: note || null }));
}

// ── Connections ──
export async function listConnections(clientId: string): Promise<Connection[]> {
  return must(await db.from("svc_connections").select("*").eq("client_id", clientId)) || [];
}
export async function saveConnection(clientId: string, platform: string, patch: Partial<Connection>) {
  must(await db.from("svc_connections").upsert({ client_id: clientId, platform, ...patch, updated_at: new Date().toISOString(),
    ...(patch.status === "connected" ? { connected_at: new Date().toISOString() } : {}) }, { onConflict: "client_id,platform" }));
}

/** This client's access to a module, set at Activation Meeting (4): view, approve or collaborate. */
export async function moduleAccess(clientId: string, module: string): Promise<"view" | "approve" | "collaborate"> {
  const { data } = await db.from("svc_client_services").select("client_access").eq("client_id", clientId).eq("module", module).maybeSingle();
  return (data?.client_access || "approve") as any;
}
export async function setModuleAccess(clientId: string, module: string, access: "view" | "approve" | "collaborate") {
  must(await db.from("svc_client_services").update({ client_access: access, updated_at: new Date().toISOString() }).eq("client_id", clientId).eq("module", module));
}

// ── AI help (studio-ai edge function) ──
type AIField = { k: string; l: string; type: string; options?: string[] };
export async function aiFill(o: { clientId: string; module: string; kind: string; noun: string; title: string; data: Record<string, any>; fields: AIField[] }): Promise<Record<string, any>> {
  const { data, error } = await supabase.functions.invoke("studio-ai", { body: { job: "fill", client_id: o.clientId, module: o.module, kind: o.kind, noun: o.noun, title: o.title, data: o.data, fields: o.fields } });
  if (error || (data as any)?.error) throw new Error((data as any)?.error || error?.message || "AI failed");
  return (data as any).data || {};
}
export async function aiIdeas(o: { clientId: string; module: string; kind: string; noun: string; fields: AIField[]; count: number; topic?: string }): Promise<{ title: string; data: Record<string, any> }[]> {
  const { data, error } = await supabase.functions.invoke("studio-ai", { body: { job: "ideas", client_id: o.clientId, module: o.module, kind: o.kind, noun: o.noun, fields: o.fields, count: o.count, topic: o.topic || null } });
  if (error || (data as any)?.error) throw new Error((data as any)?.error || error?.message || "AI failed");
  return ((data as any).items || []).filter((x: any) => x && typeof x.title === "string" && x.title.trim());
}
