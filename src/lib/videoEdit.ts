// Video studio model (Dec 17 2026): a project is a timeline of clips from the vault, text/caption overlays, an
// optional music bed and logo, color and fades. Pure helpers for timing, layout and captions; the editor
// (src/components/studio/VideoStudio.tsx) draws frames on a canvas and records the export in the browser.
// Tested in src/test/videoEdit.test.ts.

export type Aspect = "9:16" | "1:1" | "4:5" | "16:9";
export const ASPECTS: { k: Aspect; l: string; w: number; h: number }[] = [
  { k: "9:16", l: "Reel / Short / Story", w: 1080, h: 1920 }, { k: "1:1", l: "Square feed", w: 1080, h: 1080 },
  { k: "4:5", l: "Portrait feed", w: 1080, h: 1350 }, { k: "16:9", l: "YouTube / LinkedIn", w: 1920, h: 1080 },
];
export const sizeOf = (a: Aspect) => ASPECTS.find((x) => x.k === a)!;

export interface Clip { id: string; assetId: string; name: string; src?: string; duration: number; in: number; out: number; speed: number; volume: number; fit: "fill" | "fit"; zoom: number; panX: number; panY: number; transition: "cut" | "fade" }
export type TextStyle = "caption" | "title" | "lower_third" | "label";
export interface TextOv { id: string; text: string; start: number; end: number; x: number; y: number; size: number; color: string; bg: boolean; style: TextStyle }
export interface Project {
  aspect: Aspect; clips: Clip[]; texts: TextOv[];
  music: { assetId: string; name: string; volume: number; offset: number } | null;
  logo: { assetId: string; name: string; corner: "tl" | "tr" | "bl" | "br"; size: number } | null;
  color: { brightness: number; contrast: number; saturate: number };
  fadeIn: number; fadeOut: number; progressBar: boolean;
}
export const newProject = (aspect: Aspect = "9:16"): Project => ({
  aspect, clips: [], texts: [], music: null, logo: null, color: { brightness: 100, contrast: 100, saturate: 100 }, fadeIn: 0.3, fadeOut: 0.5, progressBar: false,
});
export const uid = () => Math.random().toString(36).slice(2, 10);
export const clipLen = (c: Clip) => Math.max(0.05, (c.out - c.in) / (c.speed || 1));
export const totalLen = (p: Project) => p.clips.reduce((n, c) => n + clipLen(c), 0);

/** Which clip plays at timeline time t, and where in its source. */
export function locate(p: Project, t: number): { index: number; clip: Clip; start: number; source: number } | null {
  let start = 0;
  for (let i = 0; i < p.clips.length; i++) {
    const c = p.clips[i], len = clipLen(c);
    if (t < start + len || i === p.clips.length - 1) return { index: i, clip: c, start, source: Math.min(c.out, c.in + Math.max(0, t - start) * c.speed) };
    start += len;
  }
  return null;
}
/** Timeline start of each clip. */
export const starts = (p: Project) => { let s = 0; return p.clips.map((c) => { const x = s; s += clipLen(c); return x; }); };

/** Where to draw a source frame of sw×sh into a W×H canvas: fill (crop) or fit (letterbox), with zoom and pan. */
export function placement(sw: number, sh: number, W: number, H: number, c: Pick<Clip, "fit" | "zoom" | "panX" | "panY">) {
  const base = c.fit === "fill" ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
  const s = base * (c.zoom || 1);
  const dw = sw * s, dh = sh * s;
  const spareX = Math.max(0, dw - W) / 2, spareY = Math.max(0, dh - H) / 2;
  return { dx: (W - dw) / 2 - (c.panX || 0) * spareX, dy: (H - dh) / 2 - (c.panY || 0) * spareY, dw, dh };
}

/** 0–1 opacity for the whole video at time t from the fade in/out. */
export function fadeAt(t: number, total: number, fadeIn: number, fadeOut: number): number {
  let a = 1;
  if (fadeIn > 0 && t < fadeIn) a = Math.min(a, t / fadeIn);
  if (fadeOut > 0 && t > total - fadeOut) a = Math.min(a, Math.max(0, (total - t) / fadeOut));
  return Math.max(0, Math.min(1, a));
}
/** Dip-to-black around a "fade" transition into clip i (0.4s total). */
export function transitionDim(p: Project, t: number): number {
  const st = starts(p);
  let dim = 0;
  p.clips.forEach((c, i) => { if (i > 0 && c.transition === "fade") { const d = Math.abs(t - st[i]); if (d < 0.2) dim = Math.max(dim, 1 - d / 0.2); } });
  return dim;
}

/** Splits a transcript into timed captions of about `words` words, spread across [from, to]. */
export function autoCaptions(text: string, from: number, to: number, words = 6): TextOv[] {
  const w = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!w.length || to <= from) return [];
  const chunks: string[] = [];
  for (let i = 0; i < w.length; i += words) chunks.push(w.slice(i, i + words).join(" "));
  const per = (to - from) / chunks.length;
  return chunks.map((c, i) => ({ id: uid(), text: c, start: +(from + i * per).toFixed(2), end: +(from + (i + 1) * per).toFixed(2), x: 0.5, y: 0.78, size: 5.2, color: "#ffffff", bg: true, style: "caption" }));
}

const ts = (s: number) => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000), r = ms % 1000; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(r).padStart(3, "0")}`; };
export function toSrt(texts: TextOv[]): string {
  return texts.filter((t) => t.style === "caption").sort((a, b) => a.start - b.start).map((t, i) => `${i + 1}\n${ts(t.start)} --> ${ts(t.end)}\n${t.text}\n`).join("\n");
}
export function fromSrt(srt: string): TextOv[] {
  const out: TextOv[] = [];
  const toSec = (x: string) => { const [h, m, rest] = x.trim().split(":"); const [s, ms] = rest.split(/[,.]/); return +h * 3600 + +m * 60 + +s + (+ms || 0) / 1000; };
  for (const b of srt.replace(/\r/g, "").split(/\n\n+/)) {
    const lines = b.trim().split("\n"); const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, z] = lines[i].split("-->");
    const text = lines.slice(i + 1).join(" ").trim();
    if (text) out.push({ id: uid(), text, start: toSec(a), end: toSec(z), x: 0.5, y: 0.78, size: 5.2, color: "#ffffff", bg: true, style: "caption" });
  }
  return out;
}

/** Text preset look. size is % of the frame height. */
export const PRESET: Record<TextStyle, Partial<TextOv>> = {
  caption: { y: 0.78, size: 5.2, bg: true, color: "#ffffff" },
  title: { y: 0.42, size: 8, bg: false, color: "#ffffff" },
  lower_third: { x: 0.5, y: 0.86, size: 4, bg: true, color: "#ffffff" },
  label: { x: 0.5, y: 0.12, size: 4, bg: true, color: "#0b1220" },
};

/** Wraps words to lines no wider than maxW using a measure function. */
export function wrap(text: string, maxW: number, measure: (s: string) => number): string[] {
  const out: string[] = []; let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) > maxW && line) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/** Best recording format the browser supports, MP4 first. */
export function recorderType(isSupported: (t: string) => boolean): { mime: string; ext: string } {
  for (const t of ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) if (isSupported(t)) return { mime: t, ext: t.startsWith("video/mp4") ? "mp4" : "webm" };
  return { mime: "", ext: "webm" };
}
