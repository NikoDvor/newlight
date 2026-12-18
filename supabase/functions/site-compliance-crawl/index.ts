// site-compliance-crawl (Dec 17 2026): reads a firm's public website (up to 25 pages on the same domain) and returns
// each page's visible text, title and links, so the browser can run the compliance rules over every page
// (src/lib/compliance). Used by Compliance → Scan a website (clients' own sites and prospects' sites for sales).
// Read-only, public pages only; refuses private/local addresses. Nothing is saved here.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getCaller } from "../_shared/auth.ts";

const json = (p: unknown, status = 200) => new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const MAX_PAGES = 25;
const PAGE_BYTES = 1_500_000;
// Pages most likely to carry marketing claims, crawled first.
const PRIORITY = /(about|team|who-we-are|our-story|services|what-we-do|wealth|retire|planning|invest|insurance|annuit|review|testimonial|client|award|recogn|press|media|news|fee|pricing|contact|faq|why|approach|process|disclos|legal)/i;
const SKIP = /\.(pdf|jpe?g|png|gif|svg|webp|mp4|mp3|zip|docx?|xlsx?|pptx?|ics|css|js|xml|json)(\?|$)/i;

function privateHost(h: string): boolean {
  const host = h.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) return true;
  if (/^\[?(::1|fe80:|fc|fd)/.test(host)) return true;
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

function decode(s: string): string {
  return s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&reg;/g, "®").replace(/&trade;/g, "™").replace(/&copy;/g, "©").replace(/&mdash;/g, "—").replace(/&ndash;/g, "–").replace(/&rsquo;|&lsquo;/g, "'").replace(/&rdquo;|&ldquo;/g, "\"")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCharCode(parseInt(n, 16)));
}

/** Visible text: drops scripts/styles/svg, keeps alt text and headings, turns blocks into line breaks. */
function pageText(html: string): { title: string; text: string; description: string } {
  const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/\s+/g, " ").trim()).slice(0, 200);
  const description = decode(html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] || "").slice(0, 400);
  let b = html.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<img[^>]*alt=["']([^"']+)["'][^>]*>/gi, " $1 ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/tr|\/header|\/footer|\/blockquote)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  b = decode(b).replace(/[ \t\f\v]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return { title, text: b.slice(0, 60000), description };
}

function links(html: string, base: URL): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["']/gi)) {
    try { const u = new URL(m[1], base); u.hash = ""; out.push(u.toString()); } catch { /* skip */ }
  }
  return out;
}

async function fetchPage(url: string): Promise<{ html: string; finalUrl: string } | { error: string }> {
  try {
    const r = await fetch(url, { redirect: "follow", headers: { "User-Agent": "NewLightComplianceScanner/1.0 (+https://newlight-app.com)", Accept: "text/html" }, signal: AbortSignal.timeout(12000) });
    const ct = r.headers.get("content-type") || "";
    if (!r.ok) return { error: `HTTP ${r.status}` };
    if (!/text\/html|application\/xhtml/i.test(ct)) return { error: "Not a web page" };
    const buf = new Uint8Array(await r.arrayBuffer());
    return { html: new TextDecoder().decode(buf.slice(0, PAGE_BYTES)), finalUrl: r.url || url };
  } catch (e: any) {
    return { error: e?.name === "TimeoutError" ? "Timed out" : "Couldn't load" };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const c = await getCaller(req, sb);
    if (!c.ok) return json({ error: c.error }, c.status);
    const b = await req.json().catch(() => ({}));
    let start: URL;
    try { start = new URL(/^https?:\/\//i.test(String(b?.url || "")) ? String(b.url) : `https://${String(b?.url || "").trim()}`); } catch { return json({ error: "That isn't a valid web address" }, 400); }
    if (!/^https?:$/.test(start.protocol) || privateHost(start.hostname)) return json({ error: "Only public websites can be scanned" }, 400);
    const limit = Math.min(MAX_PAGES, Math.max(1, Number(b?.max_pages) || 15));

    const host = start.hostname.replace(/^www\./, "");
    const seen = new Set<string>();
    const queue: string[] = [start.toString()];
    const pages: any[] = [];
    const allLinks = new Set<string>();
    while (queue.length && pages.length < limit) {
      // Highest-priority URL first (home page is first in the queue).
      queue.sort((x, y) => (pages.length === 0 ? 0 : Number(PRIORITY.test(y)) - Number(PRIORITY.test(x))));
      const url = queue.shift()!;
      const key = url.replace(/\/$/, "").toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const got = await fetchPage(url);
      if ("error" in got) { pages.push({ url, error: got.error }); continue; }
      const base = new URL(got.finalUrl);
      if (base.hostname.replace(/^www\./, "") !== host || privateHost(base.hostname)) { pages.push({ url, error: "Redirected off the site" }); continue; }
      const { title, text, description } = pageText(got.html);
      const ls = links(got.html, base);
      ls.forEach((l) => allLinks.add(l));
      pages.push({ url: base.toString(), title, description, text, words: text.split(/\s+/).length });
      for (const l of ls) {
        try {
          const u = new URL(l);
          if (u.hostname.replace(/^www\./, "") !== host || SKIP.test(u.pathname) || /^(mailto|tel):/.test(l)) continue;
          if (!seen.has(l.replace(/\/$/, "").toLowerCase()) && queue.length < 400) queue.push(u.toString());
        } catch { /* skip */ }
      }
    }
    const linkList = [...allLinks];
    const has = (re: RegExp) => linkList.some((l) => re.test(l));
    return json({
      site: start.origin, host, pages,
      site_links: {
        brokercheck: has(/brokercheck\.finra\.org/i), finra: has(/finra\.org/i), sipc: has(/sipc\.org/i),
        adviserinfo: has(/adviserinfo\.sec\.gov/i), form_adv: has(/adv|adviserinfo/i), form_crs: has(/crs/i),
      },
      crawled_at: new Date().toISOString(),
    });
  } catch (e: any) {
    return json({ error: e?.message || "Failed" }, 500);
  }
});
