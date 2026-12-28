// Public email unsubscribe for firm emails (Dec 28 2026, Niko · one opt-out list).
// GET shows a confirm button (so mail scanners that open links don't unsubscribe anyone); POST unsubscribes — also the
// one-click List-Unsubscribe-Post from Gmail / Apple Mail. The address goes on the firm's do-not-contact list
// (firm_optout_email), which also stops calls and texts to the same person. Trusts only the signed link.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { unsubSig, sameSig, unsubSecret } from "../_shared/unsubscribe.ts";
import { withErrorLog } from "../_shared/edgeErrors.ts";

const page = (title: string, body: string, status = 200) => new Response(
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>` +
  `<body style="font-family:system-ui,sans-serif;max-width:420px;margin:15vh auto;padding:0 20px;color:#111827;text-align:center">${body}</body></html>`,
  { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

Deno.serve(withErrorLog("firm-unsubscribe", async (req) => {
  const url = new URL(req.url);
  const c = url.searchParams.get("c") || "", e = (url.searchParams.get("e") || "").trim().toLowerCase(), s = url.searchParams.get("s") || "";
  const secret = unsubSecret();
  if (!secret || !/^[0-9a-f-]{36}$/i.test(c) || !/^[^\s@]+@[^\s@]+$/.test(e) || !sameSig(s, await unsubSig(secret, c, e)))
    return page("Link not valid", "<h2>This link isn't valid</h2><p>Reply to the email and ask to be removed, and we'll take care of it.</p>", 400);

  if (req.method === "GET") {
    return page("Unsubscribe", `<h2>Unsubscribe?</h2><p>${e.replace(/[<>&"]/g, "")} will stop getting emails, calls and texts from this firm.</p>` +
      `<form method="post"><button style="padding:10px 20px;border:0;border-radius:8px;background:#111827;color:#fff;font-size:15px;cursor:pointer">Unsubscribe</button></form>`);
  }
  if (req.method !== "POST") return page("Not allowed", "<p>Not allowed.</p>", 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await sb.rpc("firm_optout_email", { p_client_id: c, p_email: e });
  if (error) throw new Error(`firm_optout_email: ${error.message}`);
  if (data !== true) return page("Link not valid", "<h2>This link isn't valid</h2>", 400);
  return page("Unsubscribed", "<h2>You're unsubscribed</h2><p>You won't hear from this firm again by email, phone or text.</p>");
}));
