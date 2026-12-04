// Account recovery without email: (1) one typed security question, (2) approve from a signed-in device.
// Public function (verify_jwt = false in config.toml); the "approve" and "deny" actions check the caller's session themselves.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const sha256 = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
const randHex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n))).map((b) => b.toString(16).padStart(2, "0")).join("");
const randInt = (min: number, max: number) => min + (crypto.getRandomValues(new Uint32Array(1))[0] % (max - min + 1));

function threeNumbers() {
  const set = new Set<number>();
  while (set.size < 3) set.add(randInt(10, 99));
  const choices = Array.from(set);
  const match = choices[randInt(0, 2)];
  return { choices, match };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!url || !key || !anon) return json({ error: "Function is not configured" }, 500);
    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const email = String(body.email || "").trim().toLowerCase();

    // ---- which question does this email have? (unknown emails get a stable fake one, so accounts can't be probed)
    if (action === "question") {
      if (!email) return json({ error: "Enter your email first" }, 400);
      const { data } = await admin.rpc("nl_recovery_question_for", { _email: email });
      return json({ question_key: data });
    }

    // ---- reset the password by answering the question
    if (action === "reset_with_answer") {
      const answer = String(body.answer || "");
      const newPassword = String(body.new_password || "");
      if (!email || !answer) return json({ error: "Enter your email and answer" }, 400);
      if (newPassword.length < 8) return json({ error: "Password must be at least 8 characters" }, 400);
      const { data: check, error } = await admin.rpc("nl_recovery_check", { _email: email, _answer: answer });
      if (error) return json({ error: "Something went wrong. Try again." }, 500);
      if (check?.status !== "ok") return json({ status: check?.status || "wrong", seconds: check?.seconds ?? null });
      const { error: upErr } = await admin.auth.admin.updateUserById(check.user_id, { password: newPassword });
      if (upErr) return json({ error: upErr.message }, 400);
      return json({ status: "ok" });
    }

    // ---- ask a signed-in device to approve
    if (action === "request_approval") {
      if (!email) return json({ error: "Enter your email first" }, 400);
      const { data: uid } = await admin.rpc("nl_recovery_user_id", { _email: email });
      const { choices, match } = threeNumbers();
      const secret = randHex(24);
      const id = crypto.randomUUID();
      if (uid) {
        const { count } = await admin.from("account_recovery_requests").select("id", { count: "exact", head: true })
          .eq("user_id", uid).eq("status", "pending").gt("expires_at", new Date().toISOString());
        if ((count ?? 0) < 3) {
          await admin.from("account_recovery_requests").insert({
            id, user_id: uid, secret_hash: await sha256(secret), choices, match_number: match,
          });
        }
      }
      // Same answer whether or not the account exists.
      return json({ request_id: id, secret, match_number: match, expires_in: 300 });
    }

    // ---- the signing-in device checks whether it was approved
    if (action === "poll") {
      const id = String(body.request_id || ""); const secret = String(body.secret || "");
      const { data: row } = await admin.from("account_recovery_requests").select("*").eq("id", id).maybeSingle();
      if (!row || row.secret_hash !== (await sha256(secret))) return json({ status: "pending" });
      if (new Date(row.expires_at).getTime() < Date.now()) return json({ status: "expired" });
      if (row.status === "denied") return json({ status: "denied" });
      if (row.status === "approved" && row.token_hash) {
        await admin.from("account_recovery_requests").update({ status: "used", token_hash: null }).eq("id", id);
        return json({ status: "approved", token_hash: row.token_hash });
      }
      return json({ status: "pending" });
    }

    // ---- approve / deny: must be signed in as the same account
    if (action === "approve" || action === "deny") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) return json({ error: "Not authenticated" }, 401);
      const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { autoRefreshToken: false, persistSession: false } });
      const { data: u } = await userClient.auth.getUser();
      const caller = u?.user;
      if (!caller || !caller.email) return json({ error: "Not authenticated" }, 401);

      const id = String(body.request_id || "");
      const { data: row } = await admin.from("account_recovery_requests").select("*").eq("id", id).eq("user_id", caller.id).maybeSingle();
      if (!row || row.status !== "pending" || new Date(row.expires_at).getTime() < Date.now()) return json({ error: "This request has expired" }, 400);

      if (action === "deny") {
        await admin.from("account_recovery_requests").update({ status: "denied" }).eq("id", id);
        return json({ status: "denied" });
      }
      if (Number(body.choice) !== row.match_number) {
        await admin.from("account_recovery_requests").update({ status: "denied" }).eq("id", id);
        return json({ error: "That number doesn't match, so the request was cancelled." }, 400);
      }
      const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: "magiclink", email: caller.email });
      const tokenHash = link?.properties?.hashed_token;
      if (linkErr || !tokenHash) return json({ error: "Could not approve. Try again." }, 500);
      await admin.from("account_recovery_requests").update({ status: "approved", token_hash: tokenHash }).eq("id", id);
      return json({ status: "approved" });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: "Something went wrong. Try again." }, 500);
  }
});
