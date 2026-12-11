// Zoom Event Subscription receiver.
// Handles endpoint.url_validation and logs recording.transcript_completed
// events, fetching the transcript text and storing it on the corresponding
// bdr_calendar_events row (matched by zoom_meeting_id).
//
// Public webhook — verify_jwt must be false (see config.toml).
// Auth: Zoom sends x-zm-signature = "v0=" + HMAC_SHA256(<app secret token>, "v0:" + x-zm-request-timestamp + ":" + rawBody).
// Two Zoom apps post here: the company server-to-server app (ZOOM_WEBHOOK_SECRET_TOKEN) and the salesman
// "General app" (ZOOM_OAUTH_WEBHOOK_SECRET_TOKEN). An event signed with either one is accepted.

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { deleteZoomConnectionByZoomUser, fetchMeetingTranscript } from "../_shared/zoom.ts";
import { hmacHex, matchWebhookSecret } from "../_shared/zoomHostLogic.ts";
import { saveZoomRecording } from "../_shared/zoomRecordings.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-zm-signature, x-zm-request-timestamp",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const secrets = [Deno.env.get("ZOOM_WEBHOOK_SECRET_TOKEN"), Deno.env.get("ZOOM_OAUTH_WEBHOOK_SECRET_TOKEN")].filter(Boolean) as string[];
  if (secrets.length === 0) {
    return new Response(JSON.stringify({ error: "Missing ZOOM_WEBHOOK_SECRET_TOKEN" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const rawBody = await req.text();
  let payload: any;
  try { payload = JSON.parse(rawBody); } catch {
    return new Response("Invalid JSON", { status: 400, headers: corsHeaders });
  }

  // Which of our Zoom apps signed this request?
  const timestamp = req.headers.get("x-zm-request-timestamp") ?? "";
  const signature = req.headers.get("x-zm-signature") ?? "";
  const signedWith = await matchWebhookSecret(secrets, timestamp, rawBody, signature);

  // 1. URL validation handshake — respond with plainToken + HMAC(plainToken), using the secret of the app
  //    that asked. With only one secret configured there is nothing to choose.
  if (payload?.event === "endpoint.url_validation") {
    const secret = signedWith ?? (secrets.length === 1 ? secrets[0] : null);
    if (!secret) {
      console.warn("[zoom-webhook] url_validation signature matched no configured secret");
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const plainToken = payload?.payload?.plainToken ?? "";
    const encryptedToken = await hmacHex(secret, plainToken);
    return new Response(JSON.stringify({ plainToken, encryptedToken }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // 2. Real events must be signed by one of our apps.
  if (!signedWith) {
    console.warn("[zoom-webhook] signature mismatch");
    return new Response(JSON.stringify({ error: "Invalid signature" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const eventType: string = payload?.event ?? "unknown";
  const meetingObj = payload?.payload?.object ?? {};
  const zoomMeetingId = meetingObj?.id ? String(meetingObj.id) : null;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: logRow } = await supabase
    .from("zoom_webhook_events")
    .insert({ event_type: eventType, zoom_meeting_id: zoomMeetingId, payload })
    .select("id")
    .single();

  console.log(`[zoom-webhook] event=${eventType} meeting=${zoomMeetingId} logged=${logRow?.id}`);

  // The salesman removed our app from inside Zoom: forget their connection (meetings go back to company Zoom).
  if (eventType === "app_deauthorized") {
    const zoomUserId = payload?.payload?.user_id ? String(payload.payload.user_id) : "";
    if (zoomUserId) {
      try { await deleteZoomConnectionByZoomUser(zoomUserId); console.log(`[zoom-webhook] connection removed for zoom user ${zoomUserId}`); }
      catch (e) { console.error("[zoom-webhook] deauthorize cleanup failed:", (e as Error).message); }
    }
  }

  // 3. Recording finished → copy video, audio and transcript into the app (background, so Zoom gets 200 fast).
  if (eventType === "recording.completed") {
    const job = saveZoomRecording(supabase, payload)
      .then(async (id) => {
        console.log(`[zoom-webhook] recording saved ${id} for meeting ${zoomMeetingId}`);
        if (logRow?.id) await supabase.from("zoom_webhook_events").update({ processed_at: new Date().toISOString() }).eq("id", logRow.id);
      })
      .catch(async (e) => {
        const msg = (e as Error).message;
        console.error("[zoom-webhook] recording save error:", msg);
        if (logRow?.id) await supabase.from("zoom_webhook_events").update({ processed_at: new Date().toISOString(), error: msg }).eq("id", logRow.id);
      });
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(job); else await job;
  }

  // 3. On transcript completed, fetch and store transcript text.
  if (eventType === "recording.transcript_completed" && zoomMeetingId) {
    try {
      // The meeting may live on the salesman's own Zoom: read it with the calendar owner's connection.
      const { data: ownerEv } = await supabase.from("bdr_calendar_events")
        .select("user_id").eq("zoom_meeting_id", zoomMeetingId).order("starts_at", { ascending: false }).limit(1).maybeSingle();
      const transcript = await fetchMeetingTranscript(zoomMeetingId, ownerEv?.user_id ?? null);
      if (transcript) {
        const { error: updErr } = await supabase
          .from("bdr_calendar_events")
          .update({
            zoom_transcript: transcript,
            zoom_transcript_fetched_at: new Date().toISOString(),
          })
          .eq("zoom_meeting_id", zoomMeetingId);
        if (updErr) throw updErr;
        console.log(`[zoom-webhook] transcript stored (${transcript.length} chars) for meeting ${zoomMeetingId}`);
      } else {
        console.log(`[zoom-webhook] no transcript file yet for meeting ${zoomMeetingId}`);
      }
      if (logRow?.id) {
        await supabase.from("zoom_webhook_events")
          .update({ processed_at: new Date().toISOString() })
          .eq("id", logRow.id);
      }
    } catch (e) {
      const msg = (e as Error).message;
      console.error("[zoom-webhook] transcript fetch/store error:", msg);
      if (logRow?.id) {
        await supabase.from("zoom_webhook_events")
          .update({ processed_at: new Date().toISOString(), error: msg })
          .eq("id", logRow.id);
      }
    }
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
