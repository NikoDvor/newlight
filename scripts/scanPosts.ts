// Weekly LinkedIn drafts (Dec 31 2026, Niko): the scheduled Claude task writes its drafts to a JSON file
// [{ "title": "...", "caption": "..." }] and runs this to get the same rules check LinkedInPostVault runs.
// It prints one SQL INSERT per draft that passed (status in_review, client_visible) and lists the ones held back.
// Usage: npx tsx scripts/scanPosts.ts drafts.json <client_id> <firm_type> [week_start YYYY-MM-DD]
import { readFileSync } from "node:fs";
import { contentHash, scanContent } from "../src/lib/compliance/scan";
import { regimeFor } from "../src/lib/compliance/rules";
import { contentText } from "../src/lib/contentVault";

const [file, clientId, firmType, week] = process.argv.slice(2);
if (!file || !/^[0-9a-f-]{36}$/.test(clientId || "")) { console.error("usage: scanPosts.ts drafts.json <client_id> <firm_type> [week_start]"); process.exit(1); }
const drafts = JSON.parse(readFileSync(file, "utf8")) as { title: string; caption: string }[];
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const held: string[] = [];
for (const d of drafts) {
  const data0: Record<string, unknown> = { platforms: ["linkedin"], format: "Text", caption: d.caption.trim(), source: "weekly_ideas", week_start: week || null };
  const words = contentText({ title: d.title, data: data0 } as any);
  const r = scanContent(words, { channel: "social", regime: regimeFor(firmType as any) });
  if (r.verdict === "blocked" || r.verdict === "needs_fixes") {
    held.push(`${d.title}: ${r.hits.filter((h) => h.sev !== "review").map((h) => h.label).join(" · ")}`);
    continue;
  }
  const compliance = { verdict: r.verdict, hash: contentHash(words), checked_at: new Date().toISOString(), checked_name: "Rules check (weekly drafts)",
    hits: r.hits.map((h) => ({ sev: h.sev, label: h.label, text: h.text, fix: h.fix })), ai: null };
  console.log(`INSERT INTO svc_records (client_id, module, kind, title, status, client_visible, data) VALUES (${q(clientId)}, 'social-media', 'post', ${q(d.title.trim())}, 'in_review', true, ${q(JSON.stringify({ ...data0, compliance }))}::jsonb);`);
}
if (held.length) console.error("HELD BACK (fix and re-run):\n" + held.join("\n"));
