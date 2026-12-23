// Monthly DOL Form 5500 plan-sponsor load (Dec 23 2026, Niko · pool autopilot). Runs in GitHub Actions
// (.github/workflows/load-dol-5500.yml) because the files are large (≈130 MB zipped per form per year).
// Reads the public "Latest" datasets from askebsa.dol.gov for the last two form years, keeps callable sponsors
// (phone + ≥5 participants or ≥$100k), and posts them in batches of 1000 to the dol5500-ingest edge function.
//   env: INGEST_URL (…/functions/v1/dol5500-ingest), LOADER_KEY (nlld_…, made in the app), YEARS (optional, e.g. "2024,2025")
// Rules: src/lib/dol5500.ts (tested in src/test/dol5500.test.ts).
import { spawn } from "node:child_process";
import { createWriteStream, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { indexColumns, keepSponsor, openQuote, parseCsvLine, toSponsor, type Sponsor } from "../src/lib/dol5500";

const INGEST_URL = process.env.INGEST_URL || "";
const LOADER_KEY = process.env.LOADER_KEY || "";
if (!INGEST_URL || !LOADER_KEY) { console.error("Set INGEST_URL and LOADER_KEY"); process.exit(1); }
const now = new Date().getUTCFullYear();
const YEARS = (process.env.YEARS || `${now - 2},${now - 1}`).split(",").map((y) => Number(y.trim())).filter(Boolean);
const FORMS: { form: "5500" | "5500-SF"; file: (y: number) => string }[] = [
  { form: "5500-SF", file: (y) => `F_5500_SF_${y}_Latest.zip` },
  { form: "5500", file: (y) => `F_5500_${y}_Latest.zip` },
];

async function post(body: unknown, tries = 4): Promise<any> {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(INGEST_URL, { method: "POST", headers: { "content-type": "application/json", "x-loader-key": LOADER_KEY }, body: JSON.stringify(body) });
    if (r.ok) return r.json();
    if (r.status < 500) throw new Error(`ingest refused (${r.status}): ${await r.text()}`);
    await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
  }
  throw new Error("ingest kept failing");
}

async function loadOne(year: number, form: "5500" | "5500-SF", name: string) {
  const url = `https://askebsa.dol.gov/FOIA%20Files/${year}/Latest/${name}`;
  const dir = mkdtempSync(join(tmpdir(), "dol-"));
  const zip = join(dir, name);
  const res = await fetch(url);
  if (!res.ok || !res.body) { console.warn(`skip ${name}: ${res.status}`); return { kept: 0, seen: 0 }; }
  await pipeline(Readable.fromWeb(res.body as any), createWriteStream(zip));
  const unzip = spawn("unzip", ["-p", zip, "*.csv"], { stdio: ["ignore", "pipe", "inherit"] });
  const rl = createInterface({ input: unzip.stdout, crlfDelay: Infinity });
  let idx: ReturnType<typeof indexColumns> | null = null; let buf = ""; let seen = 0; let kept = 0; let batch: Sponsor[] = [];
  const flush = async () => { if (!batch.length) return; const r = await post({ rows: batch }); kept += batch.length; batch = []; if (kept % 20000 < 1000) console.log(`${name}: ${kept} sent`, r); };
  for await (const line of rl) {
    buf = buf ? `${buf}\n${line}` : line;
    if (openQuote(buf)) continue;
    const f = parseCsvLine(buf); buf = "";
    if (!idx) { idx = indexColumns(f, form); continue; }
    seen++;
    const s = toSponsor(f, idx, form);
    if (s && keepSponsor(s)) { batch.push(s); if (batch.length >= 1000) await flush(); }
  }
  await flush();
  return { kept, seen };
}

(async () => {
  const notes: string[] = [];
  for (const y of YEARS) for (const f of FORMS) {
    const r = await loadOne(y, f.form, f.file(y));
    console.log(`${f.file(y)}: ${r.kept} kept of ${r.seen}`);
    notes.push(`${y} ${f.form}: ${r.kept}/${r.seen}`);
  }
  await post({ done: true, note: `${new Date().toISOString().slice(0, 10)} · ${notes.join(" · ")}` });
})().catch((e) => { console.error(e); process.exit(1); });
