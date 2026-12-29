// Activation Meeting (4) → Brand (Dec 26 2026, Niko): the firm picks its exact colors by clicking — a color wheel,
// a dropper that picks any color on screen (their website or logo open next to it), colors read from their logo,
// or a ready palette. Saved as "#main, #second" in brand_colors (same field as before).
import { useEffect, useState } from "react";
import { Pipette } from "lucide-react";
import { brandColorList } from "@/components/firm/BrandPreview";

export const PALETTE = ["#0B3D91", "#1E3A8A", "#2563EB", "#0EA5E9", "#0F766E", "#15803D", "#4D7C0F", "#B45309",
  "#C2410C", "#B91C1C", "#9D174D", "#6D28D9", "#334155", "#111827", "#A16207", "#F2A900"];

/** The colors in a logo, most used first (skips white, black and grey). Pure on pixel data. */
export function logoColors(px: Uint8ClampedArray, max = 6): string[] {
  // Group similar shades, then give each group its average (the logo's real color, not a rounded one).
  const groups = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 16) {
    const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
    if (a < 200) continue;
    if (Math.max(r, g, b) - Math.min(r, g, b) < 28) continue; // white, black, grey
    const k = [r, g, b].map((v) => Math.floor(v / 32)).join(",");
    const x = groups.get(k) || { n: 0, r: 0, g: 0, b: 0 };
    x.n++; x.r += r; x.g += g; x.b += b; groups.set(k, x);
  }
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  return [...groups.values()].sort((a, b) => b.n - a.n).slice(0, max).map((x) => `#${hex(x.r / x.n)}${hex(x.g / x.n)}${hex(x.b / x.n)}`.toUpperCase());
}

export function BrandColorPicker({ value, onChange, logoUrl }: { value: string; onChange: (v: string) => void; logoUrl?: string }) {
  const [main = "", second = ""] = brandColorList(value);
  const [which, setWhich] = useState<0 | 1>(0);
  const [fromLogo, setFromLogo] = useState<string[]>([]);
  const canDrop = typeof window !== "undefined" && "EyeDropper" in window;
  const put = (c: string) => {
    const next = which === 0 ? [c, second] : [main || c, c];
    onChange(next.filter(Boolean).join(", "));
  };
  useEffect(() => {
    setFromLogo([]);
    if (!logoUrl || !/^https:\/\//i.test(logoUrl)) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        const w = Math.min(120, img.width || 120), h = Math.max(1, Math.round((w * (img.height || 1)) / (img.width || 1)));
        c.width = w; c.height = h;
        const ctx = c.getContext("2d"); if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        setFromLogo(logoColors(ctx.getImageData(0, 0, w, h).data));
      } catch { /* the logo's site doesn't allow reading it: use the dropper instead */ }
    };
    img.src = logoUrl;
  }, [logoUrl]);
  const drop = async () => {
    try { const r = await new (window as any).EyeDropper().open(); if (r?.sRGBHex) put(String(r.sRGBHex).toUpperCase()); } catch { /* cancelled */ }
  };
  const Slot = ({ n, c, label }: { n: 0 | 1; c: string; label: string }) => (
    <button type="button" onClick={() => setWhich(n)} className={`flex flex-1 items-center gap-2 rounded-lg border px-2.5 py-2 text-left ${which === n ? "border-white/50 bg-white/[0.06]" : "border-white/10"}`}>
      <span className="h-7 w-7 shrink-0 rounded-md border border-white/20" style={{ background: c || "transparent" }} />
      <span className="min-w-0"><span className="block text-[10px] uppercase tracking-wider text-white/45">{label}</span><span className="block text-xs text-white/85">{c || "Pick one"}</span></span>
    </button>
  );
  const current = which === 0 ? main : second;
  return (
    <div className="space-y-2 sm:col-span-2">
      <p className="text-[11px] text-white/55">Brand colors · tap a box, then pick its color</p>
      <div className="flex gap-2"><Slot n={0} c={main} label="Main (buttons)" /><Slot n={1} c={second} label="Second (accents)" /></div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80">
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(current) ? current : "#2563EB"} onChange={(e) => put(e.target.value.toUpperCase())} className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0" />
          Exact color
        </label>
        {canDrop && <button type="button" onClick={drop} className="flex items-center gap-1.5 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80"><Pipette className="h-3.5 w-3.5" /> Pick from screen</button>}
        <input value={current} onChange={(e) => { const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) put(v.toUpperCase()); }} placeholder="#0B3D91" className="h-7 w-24 rounded-md border border-white/10 bg-white/[0.05] px-2 text-[11px] text-white outline-none" aria-label="Hex code" />
      </div>
      {fromLogo.length > 0 && <div><p className="mb-1 text-[10px] text-white/40">From their logo</p><div className="flex flex-wrap gap-1.5">{fromLogo.map((c) => <button key={c} type="button" title={c} onClick={() => put(c)} className="h-7 w-7 rounded-md border border-white/20" style={{ background: c }} />)}</div></div>}
      <div><p className="mb-1 text-[10px] text-white/40">Ready colors</p><div className="flex flex-wrap gap-1.5">{PALETTE.map((c) => <button key={c} type="button" title={c} onClick={() => put(c)} className={`h-7 w-7 rounded-md border ${current === c ? "border-white" : "border-white/20"}`} style={{ background: c }} />)}</div></div>
      {canDrop ? <p className="text-[10px] text-white/35">Tip: open their website or logo next to this window and use Pick from screen for the exact color.</p>
        : <p className="text-[10px] text-white/35">Pick from screen works in Chrome or Edge on a computer; on other browsers use Exact color or a hex code.</p>}
    </div>
  );
}
