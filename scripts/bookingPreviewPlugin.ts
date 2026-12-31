// Dec 30 2026 (Niko): a firm's booking link (/meet/<slug>) must preview with the FIRM's name and logo when it is texted
// or emailed, not NewLight's. Link previews read the HTML before any script runs, and the app is client-rendered, so
// after each build this writes dist/meet/<slug>/index.html — the same app shell with the firm's title, description,
// image and icon — for every live firm calendar in src/data/bookingPreviews.json (refresh that file when a firm's
// branding or booking link changes). The page itself loads the normal app.
import fs from "fs";
import path from "path";
import type { Plugin } from "vite";

interface Preview { slug: string; title: string; description: string; image?: string; icon?: string }
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function withPreview(html: string, p: Preview): string {
  let out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(p.description)}">`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(p.title)}">`)
    .replace(/<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(p.title)}">`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(p.description)}">`)
    .replace(/<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(p.description)}">`)
    .replace(/<meta name="twitter:card"[^>]*>/, `<meta name="twitter:card" content="summary">`);
  if (p.image) {
    out = out
      .replace(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(p.image)}">`)
      .replace(/<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(p.image)}">`);
  }
  if (p.icon) {
    out = out.replace(/<link rel="apple-touch-icon"[^>]*>/, `<link rel="apple-touch-icon" href="${esc(p.icon)}" />`)
      .replace(/<link rel="icon"[^>]*>/g, "")
      .replace("</head>", `  <link rel="icon" href="${esc(p.icon)}" />\n  </head>`);
  }
  out = out.replace(/<meta property="og:site_name"[^>]*>/, "");
  return out;
}

export function bookingPreviewPlugin(): Plugin {
  return {
    name: "booking-previews",
    apply: "build",
    closeBundle() {
      const dist = path.resolve(__dirname, "../dist");
      const file = path.resolve(__dirname, "../src/data/bookingPreviews.json");
      if (!fs.existsSync(path.join(dist, "index.html")) || !fs.existsSync(file)) return;
      const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
      const list = JSON.parse(fs.readFileSync(file, "utf8")) as Preview[];
      for (const p of list) {
        if (!/^[a-z0-9-]+$/i.test(p.slug)) continue;
        const dir = path.join(dist, "meet", p.slug);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "index.html"), withPreview(html, p));
      }
    },
  };
}
