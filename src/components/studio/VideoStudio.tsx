// Growth Studio → Video studio (Dec 17 2026): edit a client's videos in the browser, from their vault.
//   Timeline   clips (videos and still images) in order: trim in/out, split at the playhead, reorder, duplicate,
//              speed 0.25–2×, volume, fill or fit, zoom and pan (reframe 16:9 footage for 9:16), fade transitions.
//   Text       captions, titles, lower thirds and labels with timing, position, size, color and a backing box;
//              auto-captions from a pasted transcript, SRT import and export.
//   Audio      a music bed from the vault with volume and start offset; each clip's own volume.
//   Look       brightness, contrast, saturation, fade in/out, a logo bug in any corner, a progress bar.
//   Output     9:16, 1:1, 4:5 or 16:9 at 1080p, recorded in the browser (MP4 where supported, else WebM) and saved
//              back to the vault's "Edited" folder; frames saved as thumbnails. Projects save as svc_records
//              (kind "video_project") so anyone on the team can pick them up.
// Model and pure helpers: src/lib/videoEdit.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, Copy, Download, Film, Image as ImageIcon, Loader2, Music, Pause, Play, Plus, Save, Scissors, SkipBack, Trash2, Type, Upload, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { ASPECTS, PRESET, autoCaptions, clipLen, fadeAt, fmtTime, fromSrt, locate, newProject, placement, recorderType, sizeOf, starts, toSrt, totalLen, transitionDim, uid, wrap,
  type Aspect, type Clip, type Project, type TextOv, type TextStyle } from "@/lib/videoEdit";
import { fileUrl, listAssets, listRecords, saveRecord, uploadAsset, type Asset, type Rec } from "@/lib/studioData";
import type { StudioAccess } from "@/components/studio/ModuleStudio";

const card = "rounded-2xl border border-white/10 bg-white/[0.035]";
const input = "w-full rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white outline-none focus:border-white/30";
const lbl = "block text-[10.5px] text-white/50";
type Sel = { kind: "clip"; id: string } | { kind: "text"; id: string } | { kind: "project" };

export default function VideoStudio({ clientId, module, access, hue, openAsset, onSavedToVault }: {
  clientId: string; module: string; access: StudioAccess; hue: number; openAsset?: Asset | null; onSavedToVault?: () => void;
}) {
  const [projects, setProjects] = useState<Rec[] | null>(null);
  const [rec, setRec] = useState<Rec | null>(null);
  const [p, setP] = useState<Project>(newProject());
  const [title, setTitle] = useState("Untitled video");
  const [media, setMedia] = useState<Asset[]>([]);
  const [sel, setSel] = useState<Sel>({ kind: "project" });
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [ready, setReady] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const els = useRef(new Map<string, HTMLVideoElement | HTMLImageElement>());
  const music = useRef<HTMLAudioElement | null>(null);
  const logoImg = useRef<HTMLImageElement | null>(null);
  const audio = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode; gains: Map<HTMLMediaElement, GainNode> } | null>(null);
  const clock = useRef({ base: 0, t0: 0, raf: 0 });
  const pRef = useRef(p); pRef.current = p;
  const tRef = useRef(t); tRef.current = t;
  const accent = (a: number) => `hsla(${hue},90%,62%,${a})`;
  const total = totalLen(p);
  const { w: W, h: H } = sizeOf(p.aspect);
  const ro = !access.canEdit;

  // ── data ──
  const loadProjects = useCallback(async () => { try { setProjects(await listRecords(clientId, module, "video_project")); } catch { setProjects([]); } }, [clientId, module]);
  const loadMedia = useCallback(async () => { try { setMedia((await listAssets(clientId, module)).filter((a) => ["video", "image", "audio"].includes(a.kind) && a.storage_path)); } catch { setMedia([]); } }, [clientId, module]);
  useEffect(() => { loadProjects(); loadMedia(); }, [loadProjects, loadMedia]);
  const update = (fn: (x: Project) => Project) => { setP((x) => fn(x)); setDirty(true); };

  // Opening a video from the vault starts a quick-edit project with it.
  useEffect(() => { if (openAsset) { startNew(p.aspect, openAsset); } }, [openAsset]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── media elements ──
  const ensureEl = useCallback(async (c: Clip) => {
    if (els.current.has(c.id)) return;
    const a = media.find((m) => m.id === c.assetId) || ({ storage_path: null, url: c.src } as any);
    const url = c.src || (await fileUrl(a));
    if (!url) return;
    const isImg = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(a.storage_path || "") || a.kind === "image";
    if (isImg) { const img = new Image(); img.crossOrigin = "anonymous"; img.onload = () => setReady((n) => n + 1); img.src = url; els.current.set(c.id, img); return; }
    const v = document.createElement("video"); v.crossOrigin = "anonymous"; v.preload = "auto"; v.playsInline = true; v.src = url;
    // Browser-recorded files (WebM) often report no duration until seeked to the end: find it, then trim the clip to it.
    const fitDuration = () => {
      const d = v.duration;
      if (!Number.isFinite(d) || d <= 0) return;
      setP((x) => ({ ...x, clips: x.clips.map((k) => (k.id === c.id && (k.out > d + 0.05 || k.duration !== d) ? { ...k, duration: d, out: Math.min(k.out, d), in: Math.min(k.in, Math.max(0, d - 0.1)) } : k)) }));
    };
    v.onloadedmetadata = () => { if (!Number.isFinite(v.duration)) { v.currentTime = 1e9; } else fitDuration(); };
    v.ondurationchange = () => { if (Number.isFinite(v.duration)) { fitDuration(); if (v.currentTime > v.duration - 0.01) v.currentTime = 0.01; } };
    v.onloadeddata = () => { setReady((n) => n + 1); if (v.currentTime === 0) v.currentTime = 0.01; }; // first frame shows only after a seek
    v.onseeked = () => { if (!clock.current.raf) draw(tRef.current); };
    els.current.set(c.id, v);
  }, [media]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { p.clips.forEach((c) => { ensureEl(c); }); }, [p.clips, ensureEl]);
  useEffect(() => {
    if (!p.music) { music.current = null; return; }
    const a = media.find((m) => m.id === p.music!.assetId); if (!a) return;
    fileUrl(a).then((url) => { if (!url) return; const m = new Audio(); m.crossOrigin = "anonymous"; m.src = url; m.preload = "auto"; music.current = m; });
  }, [p.music?.assetId, media]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!p.logo) { logoImg.current = null; return; }
    const a = media.find((m) => m.id === p.logo!.assetId); if (!a) return;
    fileUrl(a).then((url) => { if (!url) return; const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => draw(tRef.current); i.src = url; logoImg.current = i; });
  }, [p.logo?.assetId, media]); // eslint-disable-line react-hooks/exhaustive-deps

  const wire = (el: HTMLMediaElement, vol: number) => {
    const A = audio.current; if (!A) { el.volume = Math.min(1, vol); return; }
    let g = A.gains.get(el);
    if (!g) { const src = A.ctx.createMediaElementSource(el); g = A.ctx.createGain(); src.connect(g); g.connect(A.ctx.destination); g.connect(A.dest); A.gains.set(el, g); }
    g.gain.value = vol;
  };
  const ensureAudio = () => {
    if (audio.current) { audio.current.ctx.resume(); return; }
    const ctx = new AudioContext(); audio.current = { ctx, dest: ctx.createMediaStreamDestination(), gains: new Map() };
  };

  // ── drawing ──
  const draw = useCallback((time: number) => {
    const cv = canvasRef.current; if (!cv) return;
    const P = pRef.current; const { w, h } = sizeOf(P.aspect);
    if (cv.width !== w) cv.width = w; if (cv.height !== h) cv.height = h;
    const ctx = cv.getContext("2d")!; ctx.save(); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
    const loc = locate(P, time);
    if (loc) {
      const el = els.current.get(loc.clip.id);
      const sw = el instanceof HTMLVideoElement ? el.videoWidth : (el as HTMLImageElement | undefined)?.naturalWidth || 0;
      const sh = el instanceof HTMLVideoElement ? el.videoHeight : (el as HTMLImageElement | undefined)?.naturalHeight || 0;
      if (el && sw && sh) {
        const pl = placement(sw, sh, w, h, loc.clip);
        ctx.filter = `brightness(${P.color.brightness}%) contrast(${P.color.contrast}%) saturate(${P.color.saturate}%)`;
        try { ctx.drawImage(el as CanvasImageSource, pl.dx, pl.dy, pl.dw, pl.dh); } catch { /* not ready */ }
        ctx.filter = "none";
      }
    }
    const dim = transitionDim(P, time); if (dim > 0) { ctx.fillStyle = `rgba(0,0,0,${dim})`; ctx.fillRect(0, 0, w, h); }
    for (const tx of P.texts) if (time >= tx.start && time < tx.end) drawText(ctx, tx, w, h);
    if (P.logo && logoImg.current?.naturalWidth) {
      const lw = (w * P.logo.size) / 100, lh = (lw * logoImg.current.naturalHeight) / logoImg.current.naturalWidth, m = w * 0.04;
      ctx.globalAlpha = 0.92; ctx.drawImage(logoImg.current, P.logo.corner.endsWith("l") ? m : w - lw - m, P.logo.corner.startsWith("t") ? m : h - lh - m, lw, lh); ctx.globalAlpha = 1;
    }
    const tl = totalLen(P);
    if (P.progressBar && tl > 0) { ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(0, h - h * 0.006, w, h * 0.006); ctx.fillStyle = `hsl(${hue},90%,62%)`; ctx.fillRect(0, h - h * 0.006, (w * time) / tl, h * 0.006); }
    const a = fadeAt(time, tl, P.fadeIn, P.fadeOut); if (a < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - a})`; ctx.fillRect(0, 0, w, h); }
    ctx.restore();
  }, [hue]);
  useEffect(() => { if (!playing) draw(t); }, [p, t, ready, playing, draw]);

  // ── playback ──
  const syncMedia = (time: number, play: boolean) => {
    const P = pRef.current; const loc = locate(P, time);
    els.current.forEach((el, id) => { if (el instanceof HTMLVideoElement && (!loc || id !== loc.clip.id) && !el.paused) el.pause(); });
    if (loc) {
      const el = els.current.get(loc.clip.id);
      if (el instanceof HTMLVideoElement) {
        wire(el, loc.clip.volume);
        el.playbackRate = loc.clip.speed;
        if (Math.abs(el.currentTime - loc.source) > (play ? 0.35 : 0.04)) el.currentTime = loc.source;
        if (play && el.paused) el.play().catch(() => {});
        if (!play && !el.paused) el.pause();
      }
    }
    const m = music.current;
    if (m && P.music) {
      wire(m, P.music.volume);
      const want = P.music.offset + time;
      if (Math.abs(m.currentTime - want) > 0.4) m.currentTime = want;
      if (play && m.paused) m.play().catch(() => {}); if (!play && !m.paused) m.pause();
    }
  };
  const stop = () => { cancelAnimationFrame(clock.current.raf); clock.current.raf = 0; setPlaying(false); syncMedia(tRef.current, false); };
  const play = (from = tRef.current, onEnd?: () => void) => {
    if (!pRef.current.clips.length) return;
    ensureAudio();
    const start = from >= totalLen(pRef.current) - 0.05 ? 0 : from;
    clock.current.base = start; clock.current.t0 = performance.now(); setPlaying(true);
    const tick = () => {
      const now = clock.current.base + (performance.now() - clock.current.t0) / 1000;
      const end = totalLen(pRef.current);
      if (now >= end) { setT(end); draw(end); cancelAnimationFrame(clock.current.raf); clock.current.raf = 0; setPlaying(false); syncMedia(end, false); onEnd?.(); return; }
      syncMedia(now, true); draw(now); setT(now);
      clock.current.raf = requestAnimationFrame(tick);
    };
    syncMedia(start, true);
    clock.current.raf = requestAnimationFrame(tick);
  };
  const seek = (time: number) => { const x = Math.max(0, Math.min(total, time)); setT(x); syncMedia(x, false); draw(x); };
  useEffect(() => () => { cancelAnimationFrame(clock.current.raf); els.current.forEach((e) => { if (e instanceof HTMLVideoElement) e.pause(); }); music.current?.pause(); audio.current?.ctx.close(); }, []);

  // ── editing ──
  const addAsset = async (a: Asset) => {
    if (ro) return;
    if (a.kind === "audio") { update((x) => ({ ...x, music: { assetId: a.id, name: a.name, volume: 0.35, offset: 0 } })); toast.success(`${a.name} set as the music bed`); return; }
    const dur = a.kind === "image" ? 3 : Number(a.duration_s) || 10;
    const c: Clip = { id: uid(), assetId: a.id, name: a.name, duration: a.kind === "image" ? 3600 : dur, in: 0, out: dur, speed: 1, volume: a.kind === "image" ? 0 : 1, fit: "fill", zoom: 1, panX: 0, panY: 0, transition: "cut" };
    update((x) => ({ ...x, clips: [...x.clips, c] })); setSel({ kind: "clip", id: c.id });
  };
  const startNew = (aspect: Aspect, a?: Asset) => {
    stop(); els.current.clear(); setRec(null); setT(0);
    setP(newProject(aspect)); setTitle(a ? `${a.name.replace(/\.[^.]+$/, "")} · edit` : "Untitled video"); setSel({ kind: "project" }); setDirty(false);
    if (a) setTimeout(() => addAsset(a), 0);
  };
  const openProject = (r: Rec) => { stop(); els.current.clear(); setRec(r); setTitle(r.title); setP({ ...newProject(), ...(r.data.project || {}) }); setT(0); setSel({ kind: "project" }); setDirty(false); };
  const saveProject = async (silent = false) => {
    try {
      const r = await saveRecord(rec?.id || null, { client_id: clientId, module, kind: "video_project", title: title.trim() || "Untitled video", status: rec?.status || "draft", data: { ...(rec?.data || {}), project: p, length: Math.round(total * 10) / 10 } });
      setRec(r); setDirty(false); if (!silent) toast.success("Project saved"); loadProjects(); return r;
    } catch (e: any) { toast.error(e?.message || "Couldn't save"); return null; }
  };
  const clip = sel.kind === "clip" ? p.clips.find((c) => c.id === sel.id) : undefined;
  const text = sel.kind === "text" ? p.texts.find((x) => x.id === sel.id) : undefined;
  const setClip = (id: string, patch: Partial<Clip>) => update((x) => ({ ...x, clips: x.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const setText = (id: string, patch: Partial<TextOv>) => update((x) => ({ ...x, texts: x.texts.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const moveClip = (id: string, d: -1 | 1) => update((x) => { const i = x.clips.findIndex((c) => c.id === id), j = i + d; if (j < 0 || j >= x.clips.length) return x; const cs = [...x.clips]; [cs[i], cs[j]] = [cs[j], cs[i]]; return { ...x, clips: cs }; });
  const split = () => {
    const loc = locate(p, t); if (!loc || ro) return;
    const c = loc.clip; if (loc.source - c.in < 0.2 || c.out - loc.source < 0.2) { toast.error("Move the playhead further into the clip to split it"); return; }
    const b: Clip = { ...c, id: uid(), in: loc.source, transition: "cut" };
    update((x) => ({ ...x, clips: x.clips.flatMap((y) => (y.id === c.id ? [{ ...y, out: loc.source }, b] : [y])) }));
  };
  const addText = (style: TextStyle) => {
    const tx: TextOv = { id: uid(), text: style === "caption" ? "Caption text" : style === "title" ? "Your title" : style === "lower_third" ? "Name · Title, Firm" : "LABEL", start: +Math.max(0, Math.min(t, total - 3)).toFixed(2), end: +Math.min(total || 3, Math.max(0, Math.min(t, total - 3)) + 3).toFixed(2), x: 0.5, y: 0.5, size: 5, color: "#ffffff", bg: false, style, ...PRESET[style] } as TextOv;
    update((x) => ({ ...x, texts: [...x.texts, tx] })); setSel({ kind: "text", id: tx.id });
  };

  // ── output ──
  const thumbnail = async () => {
    const cv = canvasRef.current; if (!cv) return;
    draw(t);
    cv.toBlob(async (blob) => {
      if (!blob) return;
      try { await uploadAsset({ clientId, module, folder: "Edited", file: new File([blob], `${title} thumbnail.png`, { type: "image/png" }), name: `${title} · thumbnail ${fmtTime(t)}.png`, tags: ["thumbnail"] }); toast.success("Thumbnail saved to the vault (Edited)"); onSavedToVault?.(); loadMedia(); }
      catch (e: any) { toast.error(e?.message || "Couldn't save the thumbnail"); }
    }, "image/png");
  };
  const exportVideo = async () => {
    const cv = canvasRef.current; if (!cv || !p.clips.length) return;
    const fmt = recorderType((x) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(x));
    if (!fmt.mime) { toast.error("This browser can't record video. Use Chrome or Edge on a computer."); return; }
    stop(); ensureAudio();
    const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...audio.current!.dest.stream.getAudioTracks()]);
    const recd = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    recd.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recd.onstop = async () => {
      setExporting(null);
      const blob = new Blob(chunks, { type: fmt.mime.split(";")[0] });
      const name = `${title} · ${p.aspect.replace(":", "x")}.${fmt.ext}`;
      try {
        const saved = await uploadAsset({ clientId, module, folder: "Edited", file: new File([blob], name, { type: blob.type }), name, tags: ["exported", p.aspect], meta: { project_id: rec?.id || null } });
        const r = rec || (await saveProject(true));
        if (r) await saveRecord(r.id, { client_id: clientId, module, kind: "video_project", data: { ...(r.data || {}), project: p, last_export: saved.id, length: Math.round(total * 10) / 10 } });
        toast.success(`Exported to the vault: Edited / ${name}`); onSavedToVault?.(); loadMedia();
      } catch (e: any) { toast.error(e?.message || "Couldn't save the export"); const u = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = u; a.download = name; a.click(); }
    };
    setExporting(0); seek(0);
    await new Promise((r) => setTimeout(r, 300));
    recd.start(500);
    const prog = setInterval(() => setExporting(Math.min(99, Math.round((tRef.current / Math.max(0.1, total)) * 100))), 250);
    play(0, () => { clearInterval(prog); setTimeout(() => recd.state !== "inactive" && recd.stop(), 250); });
  };

  const st = starts(p);
  const scale = (x: number) => `${(x / Math.max(0.1, total)) * 100}%`;
  const videos = media.filter((m) => m.kind === "video"), images = media.filter((m) => m.kind === "image"), tracks = media.filter((m) => m.kind === "audio");

  return (
    <div className="space-y-3">
      {/* projects */}
      <div className="flex flex-wrap items-center gap-2">
        <Film className="h-4 w-4" style={{ color: accent(1) }} />
        <input value={title} disabled={ro} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} className="w-64 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-sm font-semibold text-white outline-none" />
        {dirty && <span className="text-[11px] text-amber-200">unsaved</span>}
        <select value="" onChange={(e) => { const r = projects?.find((x) => x.id === e.target.value); if (r) openProject(r); }} className="rounded-lg border border-white/10 bg-[#0b1220] px-2 py-1.5 text-xs text-white">
          <option value="">Open a project… ({projects?.length ?? 0})</option>{(projects || []).map((r) => <option key={r.id} value={r.id}>{r.title}{r.data.length ? ` · ${fmtTime(r.data.length)}` : ""}</option>)}
        </select>
        {!ro && <button onClick={() => startNew(p.aspect)} className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-white/80"><Plus className="h-3.5 w-3.5" />New</button>}
        <div className="ml-auto flex flex-wrap gap-2">
          {!ro && <button onClick={() => saveProject()} className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85"><Save className="h-3.5 w-3.5" />Save</button>}
          <button onClick={thumbnail} disabled={!p.clips.length || ro} className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/85 disabled:opacity-40"><Camera className="h-3.5 w-3.5" />Save frame</button>
          {!ro && <button onClick={exportVideo} disabled={!p.clips.length || exporting != null} className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ background: accent(0.4) }}>
            {exporting != null ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Exporting {exporting}%</> : <><Download className="h-3.5 w-3.5" />Export {p.aspect}</>}</button>}
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[230px_1fr_300px]">
        {/* media bin */}
        <div className={`${card} max-h-[640px] overflow-y-auto p-3`}>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-white/55">Media from the vault</p>
          {media.length === 0 && <p className="text-[11px] text-white/45">Upload videos, photos and music in the Video vault or Asset library, then add them here.</p>}
          {[["Videos", videos, Film], ["Photos", images, ImageIcon], ["Music", tracks, Music]].map(([l, list, I]: any) => list.length > 0 && (
            <div key={l} className="mb-3"><p className="mb-1 text-[10px] font-semibold text-white/45">{l}</p>
              {list.map((a: Asset) => (
                <button key={a.id} disabled={ro} onClick={() => addAsset(a)} className="mb-1 flex w-full items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-left text-[11px] text-white hover:border-white/30 disabled:opacity-60">
                  <I className="h-3 w-3 shrink-0 text-white/50" /><span className="min-w-0 flex-1 truncate">{a.name}</span>{a.duration_s ? <span className="text-white/40">{fmtTime(a.duration_s)}</span> : null}<Plus className="h-3 w-3 text-white/40" />
                </button>))}
            </div>))}
        </div>

        {/* preview */}
        <div className={`${card} p-3`}>
          <div className="mb-2 flex flex-wrap items-center gap-1">
            {ASPECTS.map((a) => <button key={a.k} disabled={ro} onClick={() => update((x) => ({ ...x, aspect: a.k }))} title={a.l} className={`rounded-md border px-2 py-1 text-[11px] ${p.aspect === a.k ? "text-white" : "border-white/10 text-white/55"}`} style={p.aspect === a.k ? { borderColor: accent(0.6), background: accent(0.15) } : undefined}>{a.k}</button>)}
            <span className="ml-1 text-[10.5px] text-white/40">{W}×{H}</span>
          </div>
          <div className="flex items-center justify-center rounded-xl bg-black/60 p-2" style={{ minHeight: 320 }}>
            {p.clips.length === 0 ? <div className="py-16 text-center text-sm text-white/50"><Wand2 className="mx-auto mb-2 h-6 w-6" />Add videos or photos from the left to start.</div>
              : <canvas ref={canvasRef} className="max-h-[540px] max-w-full rounded-md" style={{ aspectRatio: `${W}/${H}`, height: p.aspect === "16:9" ? "auto" : 540, width: p.aspect === "16:9" ? "100%" : "auto" }} />}
          </div>
          {/* transport */}
          <div className="mt-2 flex items-center gap-2">
            <button onClick={() => seek(0)} aria-label="To start" className="rounded-md p-1.5 text-white/70 hover:text-white"><SkipBack className="h-4 w-4" /></button>
            <button onClick={() => (playing ? stop() : play())} disabled={!p.clips.length || exporting != null} aria-label={playing ? "Pause" : "Play"} className="rounded-full p-2 text-white disabled:opacity-40" style={{ background: accent(0.45) }}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
            <span className="w-24 text-[11px] tabular-nums text-white/70">{fmtTime(t)} / {fmtTime(total)}</span>
            <input type="range" min={0} max={Math.max(0.1, total)} step={0.01} value={t} onChange={(e) => { stop(); seek(Number(e.target.value)); }} className="flex-1" aria-label="Playhead" />
            {!ro && <button onClick={split} disabled={!p.clips.length} className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80 disabled:opacity-40"><Scissors className="h-3 w-3" />Split</button>}
          </div>
          {/* timeline */}
          <div className="mt-3 space-y-1.5" onClick={(e) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); if ((e.target as HTMLElement).dataset.track) { stop(); seek(((e.clientX - r.left) / r.width) * total); } }}>
            <div className="relative h-12 rounded-md bg-white/[0.04]" data-track="1">
              {p.clips.map((c, i) => (
                <button key={c.id} onClick={(e) => { e.stopPropagation(); setSel({ kind: "clip", id: c.id }); stop(); seek(st[i] + 0.01); }}
                  className="absolute top-1 flex h-10 items-center overflow-hidden rounded-md border px-1.5 text-left text-[10px] text-white"
                  style={{ left: scale(st[i]), width: scale(clipLen(c)), borderColor: sel.kind === "clip" && sel.id === c.id ? "#fff" : accent(0.5), background: accent(0.22) }}>
                  {c.transition === "fade" && <span className="mr-1 text-white/60">◐</span>}<span className="truncate">{c.name}</span>
                </button>))}
              {total > 0 && <div className="pointer-events-none absolute -top-1 bottom-[-4px] w-0.5 bg-white" style={{ left: scale(t) }} />}
            </div>
            <div className="relative h-7 rounded-md bg-white/[0.03]" data-track="1">
              {p.texts.map((x) => (
                <button key={x.id} onClick={(e) => { e.stopPropagation(); setSel({ kind: "text", id: x.id }); stop(); seek(x.start + 0.01); }}
                  className="absolute top-0.5 h-6 overflow-hidden truncate rounded border px-1 text-left text-[9.5px] text-white"
                  style={{ left: scale(x.start), width: scale(Math.max(0.1, x.end - x.start)), borderColor: sel.kind === "text" && sel.id === x.id ? "#fff" : "rgba(255,255,255,.25)", background: x.style === "caption" ? "rgba(250,204,21,.18)" : "rgba(167,139,250,.22)" }}>{x.text}</button>))}
              {!p.texts.length && <span className="absolute left-2 top-1.5 text-[10px] text-white/30" data-track="1">Text and captions</span>}
            </div>
            <div className="relative h-5 rounded-md bg-white/[0.03]" data-track="1">
              {p.music ? <button onClick={(e) => { e.stopPropagation(); setSel({ kind: "project" }); }} className="absolute inset-y-0.5 left-0 right-0 truncate rounded bg-emerald-500/20 px-1 text-left text-[9.5px] text-emerald-100"><Music className="mr-1 inline h-2.5 w-2.5" />{p.music.name}</button>
                : <span className="absolute left-2 top-0.5 text-[10px] text-white/30" data-track="1">Music (add a track from the left)</span>}
            </div>
          </div>
          {!ro && <div className="mt-2 flex flex-wrap gap-1.5">
            {(["caption", "title", "lower_third", "label"] as TextStyle[]).map((s) => <button key={s} onClick={() => addText(s)} disabled={!p.clips.length} className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80 disabled:opacity-40"><Type className="h-3 w-3" />{s === "lower_third" ? "Lower third" : s[0].toUpperCase() + s.slice(1)}</button>)}
            <button onClick={() => setSel({ kind: "project" })} className="rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80">Project settings</button>
          </div>}
        </div>

        {/* inspector */}
        <div className={`${card} max-h-[640px] space-y-3 overflow-y-auto p-3`}>
          {clip ? <ClipPanel c={clip} ro={ro} set={(x) => setClip(clip.id, x)} onMove={(d) => moveClip(clip.id, d)} onDup={() => update((x) => ({ ...x, clips: x.clips.flatMap((y) => (y.id === clip.id ? [y, { ...y, id: uid() }] : [y])) }))}
              onDelete={() => { update((x) => ({ ...x, clips: x.clips.filter((y) => y.id !== clip.id) })); setSel({ kind: "project" }); }} />
            : text ? <TextPanel x={text} ro={ro} total={total} set={(v) => setText(text.id, v)} onDelete={() => { update((x) => ({ ...x, texts: x.texts.filter((y) => y.id !== text.id) })); setSel({ kind: "project" }); }} />
            : <ProjectPanel p={p} ro={ro} media={media} total={total} update={update} />}
        </div>
      </div>
    </div>
  );
}

function drawText(ctx: CanvasRenderingContext2D, tx: TextOv, w: number, h: number) {
  const fs = (h * tx.size) / 100;
  ctx.font = `${tx.style === "title" ? 800 : 700} ${fs}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const lines = wrap(tx.text, w * 0.86, (s) => ctx.measureText(s).width);
  const lh = fs * 1.22, cx = tx.x * w, cy = tx.y * h - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => {
    const y = cy + i * lh;
    if (tx.bg) { const mw = ctx.measureText(l).width; ctx.fillStyle = tx.style === "label" ? "rgba(255,255,255,.92)" : "rgba(0,0,0,.62)"; const px = fs * 0.35; ctx.beginPath(); (ctx as any).roundRect?.(cx - mw / 2 - px, y - lh / 2, mw + px * 2, lh, fs * 0.2); ctx.fill(); }
    else { ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = fs * 0.25; }
    ctx.fillStyle = tx.color; ctx.fillText(l, cx, y); ctx.shadowBlur = 0;
  });
}

function Num({ l, v, min, max, step = 0.1, ro, on, suffix }: { l: string; v: number; min: number; max: number; step?: number; ro: boolean; on: (n: number) => void; suffix?: string }) {
  return (<label className={lbl}><span className="flex justify-between">{l}<span className="text-white/70">{Number.isInteger(step) ? v : v.toFixed(2)}{suffix}</span></span>
    <input type="range" min={min} max={max} step={step} value={v} disabled={ro} onChange={(e) => on(Number(e.target.value))} className="w-full" /></label>);
}

function ClipPanel({ c, ro, set, onMove, onDup, onDelete }: { c: Clip; ro: boolean; set: (x: Partial<Clip>) => void; onMove: (d: -1 | 1) => void; onDup: () => void; onDelete: () => void }) {
  const still = c.volume === 0 && c.duration >= 3600;
  return (<div className="space-y-2.5">
    <p className="truncate text-xs font-bold text-white">{c.name}</p>
    {still ? <Num l="Show for (seconds)" v={c.out} min={0.5} max={20} step={0.5} ro={ro} on={(n) => set({ out: n })} />
      : <><Num l="Start (in)" v={c.in} min={0} max={Math.max(0.1, c.out - 0.1)} step={0.05} ro={ro} on={(n) => set({ in: n })} suffix="s" />
        <Num l="End (out)" v={c.out} min={c.in + 0.1} max={c.duration} step={0.05} ro={ro} on={(n) => set({ out: n })} suffix="s" />
        <Num l="Speed" v={c.speed} min={0.25} max={2} step={0.05} ro={ro} on={(n) => set({ speed: n })} suffix="×" />
        <Num l="Volume" v={c.volume} min={0} max={1.5} step={0.05} ro={ro} on={(n) => set({ volume: n })} /></>}
    <div className="flex gap-1">{(["fill", "fit"] as const).map((f) => <button key={f} disabled={ro} onClick={() => set({ fit: f })} className={`flex-1 rounded-md border px-2 py-1 text-[11px] ${c.fit === f ? "border-white/50 bg-white/10 text-white" : "border-white/10 text-white/55"}`}>{f === "fill" ? "Fill frame" : "Fit inside"}</button>)}</div>
    <Num l="Zoom" v={c.zoom} min={1} max={3} step={0.05} ro={ro} on={(n) => set({ zoom: n })} suffix="×" />
    <Num l="Pan left ↔ right" v={c.panX} min={-1} max={1} step={0.02} ro={ro} on={(n) => set({ panX: n })} />
    <Num l="Pan up ↕ down" v={c.panY} min={-1} max={1} step={0.02} ro={ro} on={(n) => set({ panY: n })} />
    <label className={lbl}>Transition into this clip<select className={input + " bg-[#0b1220]"} disabled={ro} value={c.transition} onChange={(e) => set({ transition: e.target.value as any })}><option value="cut">Cut</option><option value="fade">Fade through black</option></select></label>
    {!ro && <div className="flex flex-wrap gap-1 pt-1">
      <button onClick={() => onMove(-1)} className="rounded-md border border-white/15 p-1.5 text-white/75" aria-label="Move earlier"><ArrowLeft className="h-3 w-3" /></button>
      <button onClick={() => onMove(1)} className="rounded-md border border-white/15 p-1.5 text-white/75" aria-label="Move later"><ArrowRight className="h-3 w-3" /></button>
      <button onClick={onDup} className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/75"><Copy className="h-3 w-3" />Duplicate</button>
      <button onClick={onDelete} className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-red-300/80"><Trash2 className="h-3 w-3" />Remove</button>
    </div>}
  </div>);
}

function TextPanel({ x, ro, total, set, onDelete }: { x: TextOv; ro: boolean; total: number; set: (v: Partial<TextOv>) => void; onDelete: () => void }) {
  return (<div className="space-y-2.5">
    <p className="text-xs font-bold text-white">{x.style === "lower_third" ? "Lower third" : x.style[0].toUpperCase() + x.style.slice(1)}</p>
    <label className={lbl}>Text<textarea rows={3} className={input} disabled={ro} value={x.text} onChange={(e) => set({ text: e.target.value })} /></label>
    <Num l="Starts" v={x.start} min={0} max={Math.max(0.1, total)} step={0.05} ro={ro} on={(n) => set({ start: Math.min(n, x.end - 0.1) })} suffix="s" />
    <Num l="Ends" v={x.end} min={0} max={Math.max(0.1, total)} step={0.05} ro={ro} on={(n) => set({ end: Math.max(n, x.start + 0.1) })} suffix="s" />
    <Num l="Size" v={x.size} min={2} max={14} step={0.2} ro={ro} on={(n) => set({ size: n })} suffix="%" />
    <Num l="Left ↔ right" v={x.x} min={0.05} max={0.95} step={0.01} ro={ro} on={(n) => set({ x: n })} />
    <Num l="Top ↕ bottom" v={x.y} min={0.05} max={0.95} step={0.01} ro={ro} on={(n) => set({ y: n })} />
    <div className="flex items-center gap-2">
      <label className="flex items-center gap-1 text-[11px] text-white/70"><input type="color" disabled={ro} value={x.color} onChange={(e) => set({ color: e.target.value })} />Color</label>
      <label className="flex items-center gap-1 text-[11px] text-white/70"><input type="checkbox" disabled={ro} checked={x.bg} onChange={(e) => set({ bg: e.target.checked })} />Box behind</label>
    </div>
    {!ro && <button onClick={onDelete} className="flex items-center gap-1 text-[11px] text-red-300/80"><Trash2 className="h-3 w-3" />Remove</button>}
  </div>);
}

function ProjectPanel({ p, ro, media, total, update }: { p: Project; ro: boolean; media: Asset[]; total: number; update: (fn: (x: Project) => Project) => void }) {
  const [transcript, setTranscript] = useState("");
  const srtRef = useRef<HTMLInputElement>(null);
  const images = media.filter((m) => m.kind === "image");
  const caps = p.texts.filter((x) => x.style === "caption").length;
  const downloadSrt = () => { const u = URL.createObjectURL(new Blob([toSrt(p.texts)], { type: "text/plain" })); const a = document.createElement("a"); a.href = u; a.download = "captions.srt"; a.click(); URL.revokeObjectURL(u); };
  return (<div className="space-y-3">
    <p className="text-xs font-bold text-white">Look</p>
    <Num l="Brightness" v={p.color.brightness} min={50} max={150} step={1} ro={ro} on={(n) => update((x) => ({ ...x, color: { ...x.color, brightness: n } }))} suffix="%" />
    <Num l="Contrast" v={p.color.contrast} min={50} max={150} step={1} ro={ro} on={(n) => update((x) => ({ ...x, color: { ...x.color, contrast: n } }))} suffix="%" />
    <Num l="Saturation" v={p.color.saturate} min={0} max={200} step={1} ro={ro} on={(n) => update((x) => ({ ...x, color: { ...x.color, saturate: n } }))} suffix="%" />
    <Num l="Fade in" v={p.fadeIn} min={0} max={3} step={0.1} ro={ro} on={(n) => update((x) => ({ ...x, fadeIn: n }))} suffix="s" />
    <Num l="Fade out" v={p.fadeOut} min={0} max={3} step={0.1} ro={ro} on={(n) => update((x) => ({ ...x, fadeOut: n }))} suffix="s" />
    <label className="flex items-center gap-2 text-[11px] text-white/70"><input type="checkbox" disabled={ro} checked={p.progressBar} onChange={(e) => update((x) => ({ ...x, progressBar: e.target.checked }))} />Progress bar along the bottom</label>

    <p className="pt-1 text-xs font-bold text-white">Logo</p>
    <select className={input + " bg-[#0b1220]"} disabled={ro} value={p.logo?.assetId || ""} onChange={(e) => { const a = images.find((m) => m.id === e.target.value); update((x) => ({ ...x, logo: a ? { assetId: a.id, name: a.name, corner: x.logo?.corner || "tr", size: x.logo?.size || 14 } : null })); }}>
      <option value="">No logo</option>{images.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
    {p.logo && <><div className="flex gap-1">{(["tl", "tr", "bl", "br"] as const).map((c) => <button key={c} disabled={ro} onClick={() => update((x) => ({ ...x, logo: { ...x.logo!, corner: c } }))} className={`flex-1 rounded-md border py-1 text-[10px] ${p.logo!.corner === c ? "border-white/50 text-white" : "border-white/10 text-white/50"}`}>{{ tl: "Top left", tr: "Top right", bl: "Bottom left", br: "Bottom right" }[c]}</button>)}</div>
      <Num l="Logo size" v={p.logo.size} min={6} max={40} step={1} ro={ro} on={(n) => update((x) => ({ ...x, logo: { ...x.logo!, size: n } }))} suffix="%" /></>}

    {p.music && <><p className="pt-1 text-xs font-bold text-white">Music · {p.music.name}</p>
      <Num l="Music volume" v={p.music.volume} min={0} max={1} step={0.05} ro={ro} on={(n) => update((x) => ({ ...x, music: { ...x.music!, volume: n } }))} />
      <Num l="Start the track at" v={p.music.offset} min={0} max={180} step={0.5} ro={ro} on={(n) => update((x) => ({ ...x, music: { ...x.music!, offset: n } }))} suffix="s" />
      {!ro && <button onClick={() => update((x) => ({ ...x, music: null }))} className="flex items-center gap-1 text-[11px] text-red-300/80"><X className="h-3 w-3" />Remove music</button>}</>}

    <p className="pt-1 text-xs font-bold text-white">Captions <span className="font-normal text-white/45">{caps}</span></p>
    {!ro && <>
      <textarea rows={4} className={input} placeholder="Paste what's said in the video. It's split into timed captions across the whole video." value={transcript} onChange={(e) => setTranscript(e.target.value)} />
      <div className="flex flex-wrap gap-1">
        <button disabled={!transcript.trim() || !total} onClick={() => { update((x) => ({ ...x, texts: [...x.texts.filter((t) => t.style !== "caption"), ...autoCaptions(transcript, 0, total)] })); setTranscript(""); toast.success("Captions added"); }}
          className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80 disabled:opacity-40"><Wand2 className="h-3 w-3" />Make captions</button>
        <button onClick={() => srtRef.current?.click()} className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80"><Upload className="h-3 w-3" />Import .srt</button>
        <input ref={srtRef} type="file" accept=".srt,text/plain" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const caps2 = fromSrt(await f.text()); update((x) => ({ ...x, texts: [...x.texts.filter((t) => t.style !== "caption"), ...caps2] })); toast.success(`${caps2.length} captions imported`); } e.target.value = ""; }} />
      </div>
    </>}
    {caps > 0 && <button onClick={downloadSrt} className="flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80"><Download className="h-3 w-3" />Download .srt</button>}
    <p className="pt-2 text-[10.5px] leading-4 text-white/40">Export records the video in real time in this browser, then saves it to the vault's Edited folder. Keep this tab open while it runs.</p>
  </div>);
}
