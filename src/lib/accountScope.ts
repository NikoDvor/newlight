// Account scope (Dec 15 2026): firm sub-accounts run NewLight's own admin pages, limited to one firm's data.
//
// While a firm account is open (FirmAdminLayout), every database read on a table with a client_id column is
// filtered to that firm, the clients table is filtered to the firm itself, and every other table, RPC and
// edge function returns nothing. That is the guarantee: NewLight's own data never shows inside a firm account,
// even on admin pages that were written before sub-accounts existed. Outside a firm account nothing changes.
//
// NewLight's sales tables are swapped for the firm's own copies (FIRM_TABLES), which have none of NewLight's
// triggers or jobs, so a firm's saves can never set off NewLight's reminders, texts, Zoom, pool moves or stats.
// Firms save only to those copies (plus FIRM_WRITABLE_SHARED); every other table stays read-only for them.
import type { FirmTypeKey } from "@/lib/subAccountPlan";
import { TENANT_TABLES } from "@/lib/tenantTables.generated";
import { LEAD_LINKED, currentSideFilter, keepRows } from "@/lib/recruiterSide";

export interface AccountScope {
  clientId: string;
  name: string;
  firmType: FirmTypeKey;
  steps: number[];
  readOnly: boolean;
  /** Dec 30 2026: an admin viewing (and managing) the firm as one of its people. Their own rows load, and edits save
   *  to the firm as usual (Niko: "the point is to manage everything for them"); the change log records the admin. */
  asUserId?: string | null;
  /** Dec 30 2026: a demo account (sample data and example rows allowed). Live accounts show no example rows. */
  isDemo?: boolean;
}

let current: AccountScope | null = null;

const SIDE_IN_MAX = 300;
/** Dec 30 2026 (Niko): on a recruiter's Statistics / AI Insights, narrow reads to the picked list (recruiterSide.ts). */
function sideScoped(scope: AccountScope, table: string, b: any, o?: any): any {
  if (scope.firmType !== "recruiter" || !b) return b;
  const f = currentSideFilter();
  if (!f) return b;
  if (table === "nl_bdr_leads") {
    return f.side === "candidate" ? b.eq("signal_lane", "candidate") : b.or("signal_lane.is.null,signal_lane.neq.candidate");
  }
  const kind = LEAD_LINKED[table];
  if (!kind || !f.ids || typeof b.then !== "function") return b;
  const sets = f.ids;
  // Count-only reads return no rows to drop: narrow them in the query itself (lists up to SIDE_IN_MAX ids).
  if (o?.head) {
    const list = [...(kind === "deal" ? sets.deals : sets.leads)];
    if (list.length <= SIDE_IN_MAX && typeof b.in === "function") return b.in(kind === "deal" ? "id" : "lead_id", list.length ? list : ["00000000-0000-0000-0000-000000000000"]);
    return b;
  }
  const then = b.then.bind(b);
  b.then = (res: any, rej: any) => then((r: any) => res(r && Array.isArray(r.data) ? { ...r, data: keepRows(r.data, kind, sets) } : r), rej);
  return b;
}
export const getAccountScope = () => current;
export function setAccountScope(scope: AccountScope | null) { current = scope; }

/**
 * Inside a firm account, admin links ("/admin/x") become "/firm/x" and salesman links ("/employee/x") become
 * "/firm/my/x", so NewLight's own pages link within the firm.
 */
export function scopePath<T extends string>(path: T): T {
  if (!current || typeof path !== "string") return path;
  if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/admin?")) return ("/firm" + path.slice(6)) as T;
  if (path === "/employee" || path === "/employee/generic" || path.startsWith("/employee?")) return ("/firm/my" + path.slice(path.indexOf("?") >= 0 ? path.indexOf("?") : path.length)) as T;
  if (path.startsWith("/employee/")) return ("/firm/my/" + path.slice(10)) as T;
  return path;
}

/**
 * NewLight's sales tables → the firm's own copies (docs/pending-sql/20261215150000_firm_sales_copies.sql).
 * Same columns, no NewLight triggers or jobs: nothing a firm saves can reach NewLight's texts, Zoom, pool or stats.
 */
export const FIRM_TABLES: Readonly<Record<string, string>> = Object.fromEntries(
  ["nl_bdr_leads", "bdr_calendars", "bdr_calendar_events", "bdr_meeting_outcomes", "bdr_call_outcomes", "bdr_meeting_attendees",
    "nl_bdr_dial_log", "nl_bdr_objections", "nl_discovery_numbers", "crm_deals", "crm_tasks", "sales_rep_days_off", "employee_profiles"].map((t) => [t, `firm_${t}`]),
);
/** Shared client tables a firm may also write to (its own rows only). */
export const FIRM_WRITABLE_SHARED: ReadonlySet<string> = new Set<string>([
  "client_branding", "firm_team_members", "firm_lead_pool", "firm_recruiter_settings", "lead_notes", "firm_searches", "firm_lead_rules", "firm_dnc", "firm_templates", "firm_marketing_approvals",
  "firm_compliance_settings", "firm_households", "firm_household_members", "firm_holdings", "firm_monitor_items", "firm_forms",
  "firm_form_submissions", "firm_vault_items", "firm_crm_imports", "firm_channel_profiles", "firm_channel_spend", "firm_referral_sources", "firm_referrals", "firm_training_items", "firm_training_done",
  "support_requests",
  // Dec 26 2026 audit: the firm edits its own positions (Team & Access), lead sources and practice rounds.
  "firm_positions", "firm_intake_sources", "firm_practice_sessions",
  // The firm's bell marks its own notifications read (Dec 26 2026; RLS limits it to the firm's own rows).
  "notifications",
  // Growth Studio (Dec 17 2026): a firm adds and edits these only where the module is set to collaborate (RLS checks it).
  "svc_assets", "svc_records",
  // Compliance checker (Dec 17 2026): every check run in a firm account is logged to the firm's own rows.
  "compliance_scan_log",
  // Sales teams (Dec 18 2026): a firm groups its own salespeople for Statistics → Close Rates.
  "nl_sales_teams", "nl_sales_team_members",
]);

const MAPPED = Object.keys(FIRM_TABLES).sort((a, b) => b.length - a.length).join("|");
const EMBED = new RegExp(`(^|[\\s,(:])(${MAPPED})(?=\\s*[(!])`, "g");
const HINT = new RegExp(`!((${MAPPED})_[a-z0-9_]+)`, "g");
/** Joins inside a select ("lead:nl_bdr_leads(...)", "!bdr_..._fkey") follow the firm copies too. */
export function firmSelect(columns: unknown): unknown {
  if (typeof columns !== "string") return columns;
  return columns.replace(HINT, "!firm_$1").replace(EMBED, (_m, pre, name) => pre + FIRM_TABLES[name]);
}

/** Firm tables added after the generated list was last rebuilt (Dec 23 2026); same client_id rules. */
export const EXTRA_TENANT_TABLES: ReadonlySet<string> = new Set<string>(["firm_weekly_reports", "firm_post_ideas", "firm_recruiter_settings", "firm_sign_requests", "firm_crm_names", "firm_signal_pulls", "firm_signal_closures", "lead_notes", "firm_change_log", "firm_login_log", "firm_crm_feeds", "firm_dialing_weeks", "firm_searches", "firm_email_enrollments",
  // Dec 26 2026 audit: newer firm tables the firm screens read, which were coming back empty inside a firm account.
  "firm_positions", "firm_intake_sources", "firm_lead_intake", "firm_practice_sessions", "voice_calls"]);
/** Tables with no customer data that firm accounts may read unfiltered. Empty on purpose: add only after review. */
export const SHARED_TABLES: ReadonlySet<string> = new Set<string>(["nl_plan_sponsors"]); // read-only; row-level security decides
/** NewLight's service work for the firm (Dec 17 2026): read inside the firm account, filtered to the firm, never written. */
export const SERVICE_TABLES: ReadonlySet<string> = new Set<string>(["svc_client_services", "svc_work_items", "svc_metrics", "svc_client_plan"]);
/** RPCs and edge functions allowed inside a firm account (each must take the firm's id). None yet. */
export const FIRM_RPCS: ReadonlySet<string> = new Set<string>(["firm_claim_leads", "firm_submit_post_ideas", "firm_set_fees", "firm_set_candidate_plan", "firm_set_placements", "firm_claim_signal_leads", "firm_signal_summary", "firm_signal_new_key", "firm_set_dialing_week", "firm_signal_paste", "firm_set_lead_mix", "firm_email_plan", "firm_team_logins", "firm_log_login", "firm_sent_messages", "firm_reset_mfa", "firm_set_my_room", "firm_close_step", "firm_crm_connection_status", "firm_two_step_status", "log_app_error", "svc_client_decide", "svc_client_review", "firm_linkedin_todos_close", "firm_mark_me_active",
  // Dec 26 2026 audit: firm functions the firm screens call that were missing here, so inside a firm they silently did nothing.
  "firm_activation_status", "firm_autopilot_preview", "firm_crm_hub_status", "firm_intake_add", "firm_intake_new_source", "firm_my_checkins",
  "firm_set_autopilot", "firm_transfer_owner", "firm_team_contact", "voice_status_for_me", "firm_reassign_leads",
  "firm_log_data_export"]);
/** Firm-safe functions that take their own arguments (no p_client_id): passed through unchanged. Each checks access itself. */
export const FIRM_RPCS_AS_IS: ReadonlySet<string> = new Set<string>(["is_nl_staff_me", "my_calendar_link", "firm_sign_mark_paid", "svc_client_edit_post", "firm_my_todos", "firm_todo_done", "calendar_new_feed", "calendar_set_busy_url", "my_calendar_connections", "calendar_disconnect", "firm_member_handoff", "firm_intake_new_token", "firm_set_my_phone",
  "firm_form_public", "firm_form_submit", "firm_public_book", "firm_public_book_general", "get_public_firm_login", "get_public_firm_branding", "get_public_firm_calendar",
  "get_public_firm_booked_slots", "published_site_client", "growth_lead_funnel", "growth_site_daily", "growth_site_pages", "growth_site_traffic",
  "get_client_oauth_connection_status"]);
/** NewLight functions the admin pages call → the firm versions on the firm's own tables (each takes p_client_id). */
export const FIRM_RPC_MAP: Readonly<Record<string, string>> = {
  nl_rep_scorecard: "firm_rep_scorecard",
  nl_rep_scorecard_all: "firm_rep_scorecard_all",
  nl_pool_stats: "firm_pool_stats",
  admin_reassign_leads: "firm_reassign_leads",
  nl_meeting_effort: "firm_meeting_effort",
  // Dec 22 2026: the salesperson tools (Dialer, My Leads, My Stats, profile) on the firm's own tables.
  nl_dialer_lead_details: "firm_dialer_lead_details",
  nl_dialer_find_by_phone: "firm_dialer_find_by_phone",
  check_lead_claimed: "firm_check_lead_claimed",
  nl_noshows_to_rebook: "firm_noshows_to_rebook",
  set_my_avatar: "firm_set_my_avatar",
};
/** A NewLight function that changes data and has no firm version: refuse it out loud instead of pretending it saved. */
export const isWriteRpc = (fn: string) =>
  /^(nl_|firm_|admin_)?(save|delete|log|mark|update|set|activate|submit|send|create|claim|reassign|approve|book|assign)_/.test(fn) ||
  /_(save|delete|end|skip|countersign|import|pull|pull_now|move|assign|refresh_status|offboard_assets|reactivation)$/.test(fn);
export const FIRM_FUNCTIONS: ReadonlySet<string> = new Set<string>(["calendar-busy-sync", "calendar-oauth", "push-send", "invite-user", "firm-lead-finder", "nl-billing", "studio-ai", "compliance-ai-review", "site-compliance-crawl",
  // Dec 26 2026 audit: firm functions called from inside a firm account (each checks the caller's access to client_id itself).
  // Before this the two-step screen, in-app calling, practice rounds and CRM / sending-domain setup were refused inside firms.
  "firm-two-step", "voice-call", "voice-setup", "practice-bot", "firm-crm-connect", "firm-crm-feed-sync", "firm-sending-domain", "crm-hub"]);
/** Roles a firm account may invite: the firm's own people only, never NewLight staff or admins. */
export const FIRM_INVITE_ROLES: ReadonlySet<string> = new Set<string>(["client_owner", "client_team"]);

/** The body an edge function gets from a firm account, or null if the call isn't allowed. Exported for tests. */
export function firmFunctionBody(scope: AccountScope, name: string, body: any): Record<string, unknown> | null {
  if (!FIRM_FUNCTIONS.has(name)) return null;
  const b = { ...(body || {}), client_id: scope.clientId };
  // The firm's own plan and payments only (what a client sees on Billing); never NewLight's admin billing actions.
  if (name === "nl-billing" && !["client_plan", "client_add_revenue"].includes(String(b.action))) return null;
  if (name === "invite-user") {
    if (!FIRM_INVITE_ROLES.has(b.role) || b.replace_roles) return null;
  }
  return b;
}

export const VIEW_ONLY_MESSAGE = "This is a view-only demo. Nothing here can be changed.";
export const LOOK_ONLY_MESSAGE = "You're viewing as someone else: look only. Nothing here is saved.";
export const NOT_SAVABLE_MESSAGE = "This can't be changed from a firm account yet.";
export const NOT_READY_MESSAGE = "Not connected for firm accounts yet.";
/** A NewLight-side action (service tools, NewLight billing, NewLight messages) pressed inside a firm account. */
export const NEWLIGHT_RUNS_IT = "NewLight's team runs this for your firm.";

type Result = { data: unknown; error: { message: string } | null; count: number | null; status: number; statusText: string };
const ok = (data: unknown): Result => ({ data, error: null, count: 0, status: 200, statusText: "OK" });
const fail = (message: string): Result => ({ data: null, error: { message }, count: null, status: 403, statusText: "Forbidden" });

/** A query builder that ignores every filter and resolves to a fixed result (empty list, or null for single). */
export function stubQuery(result: Result): any {
  let single = false;
  const settle = () => Promise.resolve(single && !result.error ? { ...result, data: null } : result);
  const proxy: any = new Proxy(function () { /* chainable */ }, {
    get(_t, prop) {
      if (prop === "then") return (res: any, rej: any) => settle().then(res, rej);
      if (prop === "catch") return (rej: any) => settle().catch(rej);
      if (prop === "finally") return (f: any) => settle().finally(f);
      return () => { if (prop === "single" || prop === "maybeSingle") single = true; return proxy; };
    },
  });
  return proxy;
}

const withClient = (rows: any, clientId: string) =>
  Array.isArray(rows) ? rows.map((r) => ({ ...r, client_id: clientId })) : { ...rows, client_id: clientId };

/** What `from(table)` gives a firm account. Exported for tests. `real(name)` is the unpatched from(). */
/** Admin code asks for "NewLight's own rows" with client_id IS NULL; inside a firm those are the firm's rows. */
export function firmFilters(b: any, clientId: string): any {
  if (!b || typeof b.is !== "function") return b;
  const is = b.is.bind(b);
  b.is = (c: string, v: unknown) => (c === "client_id" && v === null ? b : is(c, v));
  if (typeof b.or === "function") {
    const or = b.or.bind(b);
    b.or = (f: unknown, o?: unknown) => or(typeof f === "string" ? f.replace(/client_id\.is\.null/g, `client_id.eq.${clientId}`) : f, o);
  }
  return b;
}

export function scopedFrom(scope: AccountScope, table: string, real: (name: string) => any): any {
  const isClients = table === "clients";
  const copy = FIRM_TABLES[table];
  if (!copy && !isClients && !TENANT_TABLES.has(table) && !EXTRA_TENANT_TABLES.has(table) && !SHARED_TABLES.has(table) && !SERVICE_TABLES.has(table)) {
    return { select: () => stubQuery(ok([])), insert: () => stubQuery(fail(NOT_READY_MESSAGE)), upsert: () => stubQuery(fail(NOT_READY_MESSAGE)), update: () => stubQuery(fail(NOT_READY_MESSAGE)), delete: () => stubQuery(fail(NOT_READY_MESSAGE)) };
  }
  const qb = real(copy || table);
  const locked = () => stubQuery(fail(scope.readOnly ? VIEW_ONLY_MESSAGE : NOT_SAVABLE_MESSAGE));
  if (SHARED_TABLES.has(table)) return { select: (...a: any[]) => qb.select(...a), insert: locked, upsert: locked, update: locked, delete: locked };
  const col = isClients ? "id" : "client_id";
  // Writes: only the firm's own copies (and a few reviewed shared tables), never while view-only, never clients.
  const canWrite = !scope.readOnly && !isClients && (!!copy || FIRM_WRITABLE_SHARED.has(table));
  return {
    select: (cols?: any, o?: any) => sideScoped(scope, table, firmFilters(qb.select(copy ? firmSelect(cols) : cols, o).eq(col, scope.clientId), scope.clientId), o),
    insert: (rows: any, o?: any) => (canWrite ? qb.insert(withClient(rows, scope.clientId), o) : locked()),
    upsert: (rows: any, o?: any) => (canWrite ? qb.upsert(withClient(rows, scope.clientId), o) : locked()),
    update: (v: any, o?: any) => (canWrite ? firmFilters(qb.update(v, o).eq(col, scope.clientId), scope.clientId) : locked()),
    delete: (o?: any) => (canWrite ? firmFilters(qb.delete(o).eq(col, scope.clientId), scope.clientId) : locked()),
  };
}

/** Keeps admin links inside the firm: any "/admin…" push or replace becomes "/firm…" while a firm is open. */
export function rewriteUrl(url: unknown): unknown {
  if (!current || typeof url !== "string") return url;
  try {
    const u = new URL(url, window.location.origin);
    if (u.origin !== window.location.origin) return url;
    const path = scopePath(u.pathname);
    return path === u.pathname ? url : path + u.search + u.hash;
  } catch { return url; }
}

const dncListeners = new Set<(phone10: string) => void>();
/** Hear about numbers marked do-not-call inside a firm account (the dial guard keeps its list current). */
export function onFirmDnc(f: (phone10: string) => void) { dncListeners.add(f); return () => { dncListeners.delete(f); }; }

/** Jan 1 2027 (Niko: "don't let demo accounts mix numbers"): on NewLight's own admin pages, reads of the tables the
 *  demo/training workspace fills never include its rows. Opening the demo itself (Switch workspace → /dashboard, or
 *  the demo firm) is not under /admin, so it still shows everything. Writes are untouched. */
export const DEMO_WORKSPACE_IDS = ["6e1a0c00-0000-4000-8000-00000000a001"];
export const DEMO_HELD_TABLES = new Set([
  "crm_deals", "crm_contacts", "crm_companies", "crm_activities", "crm_tasks", "client_call_outcomes", "sales_meetings",
  "appointments", "invoices", "proposals", "subscriptions", "financial_adjustments", "follow_up_queues", "seo_keywords",
  "seo_content_opportunities", "seo_local_visibility", "billing_accounts", "client_health_scores", "client_risk_records",
  "client_signal_snapshots", "calendars",
]);
export function adminFrom(table: string, real: (name: string) => any): any {
  const qb = real(table);
  const onAdmin = typeof window !== "undefined" && window.location.pathname.startsWith("/admin");
  if (!onAdmin || !DEMO_HELD_TABLES.has(table) || !qb || typeof qb.select !== "function") return qb;
  const select = qb.select.bind(qb);
  qb.select = (...a: any[]) => {
    let b = select(...a);
    for (const id of DEMO_WORKSPACE_IDS) b = b.filter("client_id", "isdistinct", id);
    return b;
  };
  return qb;
}

const installedOn = new WeakSet<object>();
/** Patches the app's Supabase client once (main.tsx). Inert unless a firm account is open. */
export function installAccountScope(client: any) {
  if (installedOn.has(client)) return;
  installedOn.add(client);
  const from = client.from.bind(client);
  const rpc = client.rpc.bind(client);
  // Viewing as a person: pages that ask "who is signed in?" get that person's id (their own leads, calendar and
  // numbers load). The access token stays the admin's, so database rules still check the admin.
  if (client.auth?.getUser) {
    const getUser = client.auth.getUser.bind(client.auth);
    client.auth.getUser = async (...a: any[]) => {
      const r = await getUser(...a);
      return current?.asUserId && r?.data?.user ? { ...r, data: { ...r.data, user: { ...r.data.user, id: current.asUserId } } } : r;
    };
  }
  client.from = (table: string) => (current ? scopedFrom(current, table, from) : adminFrom(table, from));
  client.rpc = (fn: string, args?: Record<string, unknown>, opts?: unknown) => {
    if (!current) return rpc(fn, args, opts);
    // NewLight's do-not-call lookup answers from the firm's own list inside a firm account.
    if (fn === "nl_dnc_flags") {
      const phones = ((args?._phones as string[]) || []).map((p) => String(p).replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")).filter((p) => p.length === 10);
      return Promise.resolve(phones.length ? scopedFrom(current, "firm_dnc", from).select("phone_normalized").in("phone_normalized", phones) : { data: [] })
        .then((r: any) => ({ data: (r.data || []).map((x: any) => x.phone_normalized), error: r.error || null }));
    }
    if (fn === "nl_mark_dnc") {
      const n = String(args?._phone || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
      if (n.length !== 10) return Promise.resolve({ data: null, error: null });
      dncListeners.forEach((f) => f(n));
      return Promise.resolve(scopedFrom(current, "firm_dnc", from).upsert({ phone_normalized: n, reason: String(args?._reason || "Marked in the Dialer") }, { onConflict: "client_id,phone_normalized", ignoreDuplicates: true }))
        .then((r: any) => ({ data: null, error: r.error || null }));
    }
    if (FIRM_RPC_MAP[fn]) return rpc(FIRM_RPC_MAP[fn], { ...(args || {}), p_client_id: current.clientId }, opts);
    if (FIRM_RPCS_AS_IS.has(fn)) return rpc(fn, args, opts);
    if (!FIRM_RPCS.has(fn)) return stubQuery(isWriteRpc(fn) ? fail(NOT_READY_MESSAGE) : ok(null));
    return rpc(fn, { ...(args || {}), p_client_id: current.clientId }, opts);
  };
  if (typeof window !== "undefined" && window.history) {
    const h = window.history;
    const push = h.pushState.bind(h);
    const replace = h.replaceState.bind(h);
    h.pushState = (data: any, unused: string, url?: string | URL | null) => push(data, unused, rewriteUrl(url) as any);
    h.replaceState = (data: any, unused: string, url?: string | URL | null) => replace(data, unused, rewriteUrl(url) as any);
  }
  // supabase-js builds a new FunctionsClient on every `client.functions` read, so wrap the getter (patching one
  // instance would be lost on the next read).
  const proto = Object.getPrototypeOf(client);
  const getter = Object.getOwnPropertyDescriptor(proto, "functions")?.get;
  Object.defineProperty(client, "functions", {
    configurable: true,
    get() {
      const fns = getter ? getter.call(client) : proto.functions;
      const invoke = fns.invoke.bind(fns);
      fns.invoke = (name: string, opts?: any) => {
        if (!current) return invoke(name, opts);
        const body = firmFunctionBody(current, name, opts && opts.body);
        if (!body) return Promise.resolve({ data: null, error: { message: NEWLIGHT_RUNS_IT } });
        return invoke(name, { ...(opts || {}), body });
      };
      return fns;
    },
  });
}
