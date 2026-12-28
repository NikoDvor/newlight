// Backend errors reach the same place as screen crashes (Dec 28 2026, Niko · Day 1): a webhook or function that throws
// or answers 5xx is logged with log_app_error (url "edge:<name>"), so Admin → App Health lists it and ops-alerts emails
// the team within 15 minutes. Only the function name, status and error text are logged — never the request body.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

type Handler = (req: Request) => Response | Promise<Response>;

/** Exported for tests: what gets written for a thrown error or a 5xx answer. */
export function edgeErrorText(name: string, err: unknown, status?: number): string {
  const base = err instanceof Error ? `${err.name}: ${err.message}` : err == null ? "" : String(err);
  return `[${name}] ${status ? `answered ${status}` : "crashed"}${base ? ` · ${base}` : ""}`.slice(0, 900);
}

async function logIt(name: string, message: string, stack: string | null) {
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    await sb.rpc("log_app_error", { p_message: message, p_stack: stack, p_url: `edge:${name}`, p_build: "edge", p_user_agent: null, p_client_id: null });
  } catch { /* logging must never break the function */ }
}

/** Wrap a Deno.serve handler: thrown errors become a 500 and are logged; 5xx answers are logged too. */
export function withErrorLog(name: string, handler: Handler): Handler {
  return async (req) => {
    try {
      const res = await handler(req);
      if (res.status >= 500) {
        let detail = "";
        try { detail = (await res.clone().text()).slice(0, 300); } catch { /* streamed */ }
        await logIt(name, edgeErrorText(name, detail, res.status), null);
      }
      return res;
    } catch (e) {
      await logIt(name, edgeErrorText(name, e), e instanceof Error ? e.stack || null : null);
      return new Response(JSON.stringify({ error: "Something went wrong" }), { status: 500, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
    }
  };
}
