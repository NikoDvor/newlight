// Worker for nl_meeting_sync_queue: gives hand-added NewLight sales meetings their Zoom link and invites, and
// keeps Zoom in step when a meeting is moved, cancelled or deleted. Woken by the database trigger (pg_net).
//
// SECURITY: this endpoint is public on purpose (a database trigger calls it), so it trusts NOTHING in the request
// except a queue id. The work itself — which meeting, whose Zoom, which email — is read from the queue row the
// trigger wrote and from the meeting itself. Each queue item runs once.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { processQueueItem } from "../_shared/meetingSync.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = await req.json().catch(() => ({}));
  const queueId = typeof body?.queue_id === "string" ? body.queue_id : "";
  if (!UUID_RE.test(queueId)) return json({ error: "queue_id is required" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // The trigger's caller waits only a few seconds: answer now, finish in the background.
  const task = processQueueItem(sb, queueId)
    .then((r) => console.log("[meeting-sync]", JSON.stringify(r)))
    .catch((e) => console.error("[meeting-sync] uncaught", e));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) { rt.waitUntil(task); return json({ accepted: true }, 202); }
  await task;
  return json({ ok: true });
});
