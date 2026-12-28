import { passwordProblem } from "../_shared/passwordRules.ts";
// Account recovery without email: one typed security question (exact match). Public function (verify_jwt = false in config.toml).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return json({ error: "Function is not configured" }, 500);
    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const email = String(body.email || "").trim().toLowerCase();

    // ---- which question does this email have? (unknown emails get a stable fake one, so accounts can't be probed)
    if (action === "question") {
      if (!email) return json({ error: "Enter your email first" }, 400);
      const { data, error } = await admin.rpc("nl_recovery_question_for", { _email: email });
      if (error || !data) return json({ error: "Could not load your question. Try again." }, 500);
      return json({ question_key: data });
    }

    // ---- reset the password by answering the question
    if (action === "reset_with_answer") {
      const answer = String(body.answer || "");
      const newPassword = String(body.new_password || "");
      if (!email || !answer) return json({ error: "Enter your email and answer" }, 400);
      { const bad = passwordProblem(newPassword); if (bad) return json({ error: bad }, 400); }
      const { data: check, error } = await admin.rpc("nl_recovery_check", { _email: email, _answer: answer });
      if (error) return json({ error: "Something went wrong. Try again." }, 500);
      if (check?.status !== "ok") return json({ status: check?.status || "wrong", seconds: check?.seconds ?? null });
      const { error: upErr } = await admin.auth.admin.updateUserById(check.user_id, { password: newPassword });
      if (upErr) return json({ error: upErr.message }, 400);
      return json({ status: "ok" });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: "Something went wrong. Try again." }, 500);
  }
});
