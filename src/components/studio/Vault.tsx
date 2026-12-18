// Growth Studio → Vault (Dec 17 2026): one client's files for one module, by folder. Upload (drag and drop, many at
// once), links (Figma, Canva, Drive), previews for images, video, audio and PDFs, versions, tags and notes, and the
// approval flow: send for review → the client approves or asks for changes. Files live in the private 'svc-vault'
// bucket; links are signed for an hour.
import { ExampleRows } from "@/components/ui/ExampleRows";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, FileText, Film, FolderPlus, Grid3X3, Image as ImageIcon, Link2, List, Loader2, Music, Search, Send, Trash2, Upload, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STATUS_TONE, statusLabel } from "@/lib/studio";
import { addLink, deleteAsset, fileUrl, listAssets, review, updateAsset, uploadAsset, type Asset } from "@/lib/studioData";
import type { StudioAccess } from "@/components/studio/ModuleStudio";

const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const input = "w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-sm text-white outline-none focus:border-white/30";
const size = (b?: number | null) => (!b ? "" : b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const dur = (s?: number | null) => (s == null ? "" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
const ICON: Record<string, any> = { image: ImageIcon, video: Film, audio: Music, doc: FileText, design: Wand2, page: Link2, other: FileText };

export default function Vault({ clientId, module, folders: presetFolders, accept, only, access, hue, onOpenVideo, refreshKey }: {
  clientId: string; module: string; folders: string[]; accept?: string; only?: "video" | "image"; access: StudioAccess; hue: number;
  onOpenVideo?: (a: Asset) => void; refreshKey?: number;
}) {
  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [folder, setFolder] = useState<string>("All");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [open, setOpen] = useState<Asset | null>(null);
  const [drag, setDrag] = useState(false);
  const [extraFolders, setExtraFolders] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const accent = (a: number) => `hsla(${hue},90%,62%,${a})`;

  const load = useCallback(async () => {
    try { const all = await listAssets(clientId, module); setAssets(only ? all.filter((a) => a.kind === only || (only === "video" && a.kind === "audio")) : all); }
    catch (e: any) { toast.error(e?.message || "Couldn't load the vault"); setAssets([]); }
  }, [clientId, module, only]);
  useEffect(() => { setAssets(null); load(); }, [load, refreshKey]);

  // Only the latest version of each file shows in the grid; older ones are in its history.
  const latest = useMemo(() => {
    const all = assets || [];
    const replaced = new Set(all.map((a) => a.parent_id).filter(Boolean) as string[]);
    return all.filter((a) => !replaced.has(a.id));
  }, [assets]);
  const folders = useMemo(() => [...new Set([...presetFolders, ...extraFolders, ...latest.map((a) => a.folder)])], [presetFolders, extraFolders, latest]);
  const shown = latest.filter((a) => (folder === "All" || a.folder === folder) && (status === "all" || a.status === status)
    && (!q.trim() || `${a.name} ${a.tags.join(" ")} ${a.note || ""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const target = folder === "All" ? presetFolders[0] || "General" : folder;

  const uploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    if (!access.canEdit) { toast.error("This service is view or approve only for this account"); return; }
    setUploading({ done: 0, total: list.length });
    let ok = 0;
    for (const f of list) {
      try { await uploadAsset({ clientId, module, folder: target, file: f, name: f.name }); ok++; }
      catch (e: any) { toast.error(`${f.name}: ${e?.message || "upload failed"}`); }
      setUploading({ done: ok, total: list.length });
    }
    setUploading(null);
    if (ok) toast.success(`${ok} file${ok === 1 ? "" : "s"} added to ${target}`);
    load();
  };

  const [ask, setAsk] = useState<null | "folder" | "link">(null);
  const [askVal, setAskVal] = useState({ a: "", b: "" });
  const submitAsk = async () => {
    if (ask === "folder") { const n = askVal.a.trim(); if (n) { setExtraFolders((x) => [...x, n]); setFolder(n); } }
    if (ask === "link") {
      const url = askVal.a.trim(); if (!url) return;
      try { await addLink({ clientId, module, folder: target, name: askVal.b.trim() || url.replace(/^https?:\/\//, "").slice(0, 60), url: /^https?:/.test(url) ? url : `https://${url}` }); load(); }
      catch (e: any) { toast.error(e?.message || "Couldn't add"); return; }
    }
    setAsk(null); setAskVal({ a: "", b: "" });
  };
  const newFolder = () => { setAsk("folder"); setAskVal({ a: "", b: "" }); };
  const link = () => { setAsk("link"); setAskVal({ a: "", b: "" }); };

  const counts = (f: string) => latest.filter((a) => f === "All" || a.folder === f).length;
  const inReview = latest.filter((a) => a.status === "in_review").length;

  return (
    <div className={`${card} p-4`}
      onDragOver={(e) => { if (access.canEdit) { e.preventDefault(); setDrag(true); } }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files); }}>
      {/* folders */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {["All", ...folders].map((f) => (
          <button key={f} onClick={() => setFolder(f)} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${folder === f ? "text-white" : "border-white/10 text-white/55 hover:text-white"}`}
            style={folder === f ? { borderColor: accent(0.6), background: accent(0.14) } : undefined}>{f} <span className="text-white/40">{counts(f)}</span></button>
        ))}
        {access.canEdit && <button onClick={newFolder} className="flex items-center gap-1 rounded-full border border-dashed border-white/20 px-2.5 py-1 text-[11px] text-white/55 hover:text-white"><FolderPlus className="h-3 w-3" />Folder</button>}
      </div>
      {/* toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative"><Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search files, tags, notes" className="w-52 rounded-lg border border-white/10 bg-white/[0.03] py-1.5 pl-7 pr-2 text-xs text-white outline-none" /></div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-white/10 bg-[#0b1220] px-2 py-1.5 text-xs text-white">
          <option value="all">Any status</option>{["draft", "in_review", "approved", "changes", "archived"].map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
        </select>
        {inReview > 0 && <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[11px] text-sky-200">{inReview} in review</span>}
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setView("grid")} aria-label="Grid" className={`rounded-md p-1.5 ${view === "grid" ? "bg-white/10 text-white" : "text-white/40"}`}><Grid3X3 className="h-3.5 w-3.5" /></button>
          <button onClick={() => setView("list")} aria-label="List" className={`rounded-md p-1.5 ${view === "list" ? "bg-white/10 text-white" : "text-white/40"}`}><List className="h-3.5 w-3.5" /></button>
          {access.canEdit && <>
            <button onClick={link} className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-white/80 hover:bg-white/5"><Link2 className="h-3.5 w-3.5" />Link</button>
            <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: accent(0.3), boxShadow: `inset 0 0 0 1px ${accent(0.55)}` }}>
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}{uploading ? `${uploading.done}/${uploading.total}` : `Upload to ${target}`}
            </button>
            <input ref={fileRef} type="file" multiple accept={accept} className="hidden" onChange={(e) => { if (e.target.files) uploadFiles(e.target.files); e.target.value = ""; }} />
          </>}
        </div>
      </div>

      {ask && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-2.5">
          <input autoFocus className={input + " max-w-xs"} placeholder={ask === "folder" ? "New folder name" : "Link (Figma, Canva, Drive, a live page…)"} value={askVal.a}
            onChange={(e) => setAskVal({ ...askVal, a: e.target.value })} onKeyDown={(e) => e.key === "Enter" && submitAsk()} />
          {ask === "link" && <input className={input + " max-w-[220px]"} placeholder="Name (optional)" value={askVal.b} onChange={(e) => setAskVal({ ...askVal, b: e.target.value })} onKeyDown={(e) => e.key === "Enter" && submitAsk()} />}
          <button onClick={submitAsk} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: accent(0.35) }}>{ask === "folder" ? "Add folder" : `Add link to ${target}`}</button>
          <button onClick={() => setAsk(null)} className="text-xs text-white/50">Cancel</button>
        </div>
      )}
      {drag && <div className="mb-3 rounded-xl border-2 border-dashed p-6 text-center text-sm text-white/70" style={{ borderColor: accent(0.6) }}>Drop to add to {target}</div>}
      {assets === null ? <p className="py-8 text-center text-sm text-white/45">Loading…</p> : shown.length === 0 ? (
        <div className="py-4">
          {latest.length === 0 ? <ExampleRows note={access.canEdit ? "Nothing here yet. Drag files in or press Upload. Files show like this:" : "Nothing here yet. Files show like this:"} rows={[{ primary: "Homepage hero photo.jpg", secondary: "Website · approved", meta: "2.4 MB" }, { primary: "Q1 results report.pdf", secondary: "Report", meta: "1.1 MB" }]} /> : <p className="text-center text-sm text-white/50">No files match.</p>}
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {shown.map((a) => <Tile key={a.id} a={a} onOpen={() => setOpen(a)} />)}
        </div>
      ) : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><tbody>
          {shown.map((a) => { const I = ICON[a.kind] || FileText; return (
            <tr key={a.id} onClick={() => setOpen(a)} className="cursor-pointer border-t border-white/[0.06] hover:bg-white/[0.03]">
              <td className="py-2 pr-2"><I className="h-4 w-4 text-white/50" /></td>
              <td className="py-2 pr-3 text-white">{a.name}{a.version > 1 && <span className="ml-1 text-[10px] text-white/45">v{a.version}</span>}</td>
              <td className="py-2 pr-3 text-[12px] text-white/50">{a.folder}</td>
              <td className="py-2 pr-3"><span className={`rounded-full px-2 py-0.5 text-[10px] ${STATUS_TONE(a.status)}`}>{statusLabel(a.status)}</span></td>
              <td className="py-2 pr-3 text-[12px] text-white/45">{size(a.size_bytes)} {dur(a.duration_s)}</td>
              <td className="py-2 text-[12px] text-white/45">{new Date(a.created_at).toLocaleDateString()}</td>
            </tr>); })}
        </tbody></table></div>
      )}

      <AssetSheet a={open} all={assets || []} folders={folders} access={access} hue={hue} onClose={() => setOpen(null)} onChanged={load}
        onOpenVideo={onOpenVideo} clientId={clientId} module={module} />
    </div>
  );
}

function Tile({ a, onOpen }: { a: Asset; onOpen: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { if (a.kind === "image" || a.kind === "video") fileUrl(a).then(setUrl); }, [a]);
  const I = ICON[a.kind] || FileText;
  return (
    <button onClick={onOpen} className="group overflow-hidden rounded-xl border border-white/10 bg-black/20 text-left transition hover:border-white/30">
      <div className="relative flex aspect-square items-center justify-center bg-black/40">
        {a.kind === "image" && url ? <img src={url} alt={a.name} loading="lazy" className="h-full w-full object-cover" />
          : a.kind === "video" && url ? <video src={`${url}#t=0.5`} preload="metadata" muted className="h-full w-full object-cover" />
          : <I className="h-8 w-8 text-white/30" />}
        <span className={`absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${STATUS_TONE(a.status)}`}>{statusLabel(a.status)}</span>
        {a.version > 1 && <span className="absolute right-1.5 top-1.5 rounded bg-black/60 px-1 text-[9px] text-white">v{a.version}</span>}
        {a.duration_s != null && <span className="absolute bottom-1.5 right-1.5 rounded bg-black/60 px-1 text-[9px] text-white">{dur(a.duration_s)}</span>}
      </div>
      <div className="p-2"><p className="truncate text-[12px] text-white">{a.name}</p><p className="truncate text-[10px] text-white/40">{a.folder}{a.width ? ` · ${a.width}×${a.height}` : ""}</p></div>
    </button>
  );
}

function AssetSheet({ a, all, folders, access, hue, onClose, onChanged, onOpenVideo, clientId, module }: {
  a: Asset | null; all: Asset[]; folders: string[]; access: StudioAccess; hue: number; onClose: () => void; onChanged: () => void;
  onOpenVideo?: (a: Asset) => void; clientId: string; module: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", folder: "", tags: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const verRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!a) return;
    setUrl(null); setNote("");
    setForm({ name: a.name, folder: a.folder, tags: a.tags.join(", "), note: a.note || "" });
    fileUrl(a).then(setUrl);
  }, [a]);
  if (!a) return null;
  const history: Asset[] = []; let p: Asset | undefined = a;
  while (p?.parent_id) { p = all.find((x) => x.id === p!.parent_id); if (p) history.push(p); }
  const run = async (fn: () => Promise<any>, ok: string) => { setBusy(true); try { await fn(); toast.success(ok); onChanged(); } catch (e: any) { toast.error(e?.message || "Couldn't save"); } finally { setBusy(false); } };
  const save = () => run(() => updateAsset(a.id, { name: form.name.trim() || a.name, folder: form.folder || a.folder, tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean), note: form.note || null }), "Saved");
  const newVersion = (f: File) => run(async () => { await uploadAsset({ clientId, module, folder: a.folder, file: f, name: a.name, parentId: a.id, version: a.version + 1, tags: a.tags }); onClose(); }, `Version ${a.version + 1} uploaded`);
  const accent = (x: number) => `hsla(${hue},90%,62%,${x})`;

  return (
    <Dialog open={!!a} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle className="flex items-center gap-2">{a.name}<span className={`rounded-full px-2 py-0.5 text-[10px] ${STATUS_TONE(a.status)}`}>{statusLabel(a.status)}</span>{a.version > 1 && <span className="text-xs text-white/45">v{a.version}</span>}</DialogTitle></DialogHeader>
        <div className="grid gap-4 md:grid-cols-5">
          <div className="md:col-span-3">
            <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded-xl bg-black/50">
              {!url ? <Loader2 className="h-5 w-5 animate-spin text-white/40" />
                : a.kind === "image" ? <img src={url} alt={a.name} className="max-h-[60vh] w-auto" />
                : a.kind === "video" ? <video src={url} controls className="max-h-[60vh] w-full" />
                : a.kind === "audio" ? <audio src={url} controls className="w-full p-4" />
                : a.mime === "application/pdf" ? <iframe src={url} title={a.name} className="h-[60vh] w-full" />
                : <a href={url} target="_blank" rel="noreferrer" className="p-6 text-sm text-sky-300 underline">Open {a.storage_path ? "file" : "link"}</a>}
            </div>
            <p className="mt-2 text-[11px] text-white/45">{a.mime || "link"} {size(a.size_bytes)} {a.width ? `· ${a.width}×${a.height}` : ""} {dur(a.duration_s)} · added {new Date(a.created_at).toLocaleString()}</p>
            {a.meta?.review_note || (a.status === "changes" && a.note) ? <p className="mt-2 rounded-lg bg-amber-400/10 p-2 text-[12px] text-amber-100">Change notes: {a.note}</p> : null}
          </div>
          <div className="space-y-2 md:col-span-2">
            <label className="block text-[11px] text-white/50">Name<input className={input} value={form.name} disabled={!access.canEdit} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="block text-[11px] text-white/50">Folder<select className={input + " bg-[#0b1220]"} value={form.folder} disabled={!access.canEdit} onChange={(e) => setForm({ ...form, folder: e.target.value })}>{folders.map((f) => <option key={f}>{f}</option>)}</select></label>
            <label className="block text-[11px] text-white/50">Tags (comma separated)<input className={input} value={form.tags} disabled={!access.canEdit} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></label>
            <label className="block text-[11px] text-white/50">Notes<textarea rows={3} className={input} value={form.note} disabled={!access.canEdit} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
            <div className="flex flex-wrap gap-2 pt-1">
              {access.canEdit && <button disabled={busy} onClick={save} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: accent(0.35) }}>Save</button>}
              {url && <a href={url} download={a.name} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80"><Download className="h-3.5 w-3.5" />Download</a>}
              {a.kind === "video" && onOpenVideo && <button onClick={() => { onOpenVideo(a); onClose(); }} className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80"><Wand2 className="h-3.5 w-3.5" />Edit in studio</button>}
              {access.canEdit && a.storage_path && <><button onClick={() => verRef.current?.click()} className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80"><Upload className="h-3.5 w-3.5" />New version</button>
                <input ref={verRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) newVersion(f); e.target.value = ""; }} /></>}
            </div>
            {/* approvals */}
            <div className="mt-2 rounded-xl border border-white/10 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">Approval</p>
              {access.isStaff && a.status !== "in_review" && a.status !== "approved" && <button disabled={busy} onClick={() => run(() => updateAsset(a.id, { status: "in_review" }), "Sent to the client for review")} className="mt-2 flex items-center gap-1 rounded-lg bg-sky-500/80 px-3 py-1.5 text-xs font-semibold text-white"><Send className="h-3.5 w-3.5" />Send for review</button>}
              {access.isStaff && <div className="mt-2 flex flex-wrap gap-1">{["draft", "approved", "archived"].filter((s) => s !== a.status).map((s) => (
                <button key={s} disabled={busy} onClick={() => run(() => updateAsset(a.id, { status: s }), `Marked ${statusLabel(s).toLowerCase()}`)} className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-white/65">Mark {statusLabel(s).toLowerCase()}</button>))}</div>}
              {!access.isStaff && access.canReview && a.status === "in_review" && (
                <div className="mt-2 space-y-2">
                  <textarea rows={2} className={input} placeholder="Notes for NewLight (needed to ask for changes)" value={note} onChange={(e) => setNote(e.target.value)} />
                  <div className="flex gap-2">
                    <button disabled={busy} onClick={() => run(() => review("asset", a.id, "approved", note), "Approved")} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"><Check className="h-3.5 w-3.5" />Approve</button>
                    <button disabled={busy || !note.trim()} onClick={() => run(() => review("asset", a.id, "changes", note), "Sent back with your notes")} className="flex items-center gap-1 rounded-lg border border-amber-400/40 px-3 py-1.5 text-xs text-amber-200"><X className="h-3.5 w-3.5" />Ask for changes</button>
                  </div>
                </div>
              )}
              {!access.isStaff && !access.canReview && <p className="mt-1 text-[11px] text-white/45">View only on this account.</p>}
              {a.status === "in_review" && access.isStaff && <p className="mt-2 text-[11px] text-sky-200">Waiting on the client.</p>}
            </div>
            {history.length > 0 && <div className="rounded-xl border border-white/10 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">Earlier versions</p>
              {history.map((h) => <HistoryRow key={h.id} h={h} />)}
            </div>}
            {access.isStaff && <button disabled={busy} onClick={() => { if (window.confirm(`Delete ${a.name}? This removes the file.`)) run(async () => { await deleteAsset(a); onClose(); }, "Deleted"); }}
              className="flex items-center gap-1 text-[11px] text-red-300/80 hover:text-red-300"><Trash2 className="h-3 w-3" />Delete file</button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function HistoryRow({ h }: { h: Asset }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { fileUrl(h).then(setUrl); }, [h]);
  return <p className="mt-1 flex items-center justify-between text-[12px] text-white/70">v{h.version} · {new Date(h.created_at).toLocaleDateString()}{url && <a href={url} target="_blank" rel="noreferrer" className="text-sky-300">Open</a>}</p>;
}
