// Dec 30 2026 (Niko): a firm's booking link must preview with the FIRM's name and logo when it is texted or emailed,
// not NewLight's. Link previews read the HTML before any script runs and the app is client-rendered, so each live
// firm calendar in src/data/bookingPreviews.json gets a small static page public/b/<slug>.html carrying the firm's
// title, description, logo and icon; it sends the visitor straight on to /meet/<slug> (keeping ?kind=meeting).
// Regenerate after editing the JSON: a vite-node script that imports writePreviews() and calls it with the repo root. The app shares the /b/ link
// whenever a slug has an entry (src/lib/bookingLinks.ts).
import fs from "fs";
import path from "path";

export interface Preview { slug: string; title: string; description: string; image?: string; icon?: string }
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function previewPage(p: Preview): string {
  const meta = [
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${esc(p.title)}">`,
    `<meta property="og:description" content="${esc(p.description)}">`,
    p.image ? `<meta property="og:image" content="${esc(p.image)}">` : "",
    `<meta name="twitter:card" content="summary">`,
    `<meta name="twitter:title" content="${esc(p.title)}">`,
    `<meta name="twitter:description" content="${esc(p.description)}">`,
    p.image ? `<meta name="twitter:image" content="${esc(p.image)}">` : "",
    p.icon ? `<link rel="icon" href="${esc(p.icon)}">` : "",
    p.icon ? `<link rel="apple-touch-icon" href="${esc(p.icon)}">` : "",
  ].filter(Boolean).join("\n  ");
  const to = `/meet/${p.slug}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${meta}
  <script>location.replace(${JSON.stringify(to)} + location.search + location.hash);</script>
</head>
<body style="background:#0f1115;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:3rem">
  <p>Opening ${esc(p.title)}…</p>
  <p><a style="color:#7cc4ff" href="${to}">Continue</a></p>
</body>
</html>
`;
}

export function writePreviews(root = path.resolve(__dirname, "..")) {
  const list = JSON.parse(fs.readFileSync(path.join(root, "src/data/bookingPreviews.json"), "utf8")) as Preview[];
  const dir = path.join(root, "public/b");
  fs.mkdirSync(dir, { recursive: true });
  for (const p of list) if (/^[a-z0-9-]+$/i.test(p.slug)) fs.writeFileSync(path.join(dir, `${p.slug}.html`), previewPage(p));
}

