// Account scope (Dec 15 2026): firm sub-accounts run NewLight's own admin pages, limited to one firm's data.
//
// While a firm account is open (FirmAdminLayout), every database read on a table with a client_id column is
// filtered to that firm, the clients table is filtered to the firm itself, and every other table, RPC and
// edge function returns nothing. That is the guarantee: NewLight's own data never shows inside a firm account,
// even on admin pages that were written before sub-accounts existed. Outside a firm account nothing changes.
//
// Writes stay locked (readOnly) until the database side is ready: firm rows must not land in the shared
// sales tables before NewLight's own reminders, texts and stats know to skip them.
import type { FirmTypeKey } from "@/lib/subAccountPlan";
import { TENANT_TABLES } from "@/lib/tenantTables.generated";

export interface AccountScope {
  clientId: string;
  name: string;
  firmType: FirmTypeKey;
  steps: number[];
  readOnly: boolean;
}

let current: AccountScope | null = null;
export const getAccountScope = () => current;
export function setAccountScope(scope: AccountScope | null) { current = scope; }

/** "/admin/x" becomes "/firm/x" inside a firm account, so admin pages link within the firm. */
export function scopePath<T extends string>(path: T): T {
  if (!current || typeof path !== "string") return path;
  return (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/admin?") ? "/firm" + path.slice(6) : path) as T;
}

/** Tables with no customer data that firm accounts may read unfiltered. Empty on purpose: add only after review. */
export const SHARED_TABLES: ReadonlySet<string> = new Set<string>([]);
/** RPCs and edge functions allowed inside a firm account (each must take the firm's id). None yet. */
export const FIRM_RPCS: ReadonlySet<string> = new Set<string>([]);
export const FIRM_FUNCTIONS: ReadonlySet<string> = new Set<string>([]);

export const VIEW_ONLY_MESSAGE = "This firm account is view-only while its data is being connected.";
export const NOT_READY_MESSAGE = "Not connected for firm accounts yet.";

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

/** What `from(table)` gives a firm account. Exported for tests. */
export function scopedFrom(scope: AccountScope, table: string, real: () => any): any {
  const isClients = table === "clients";
  if (!isClients && !TENANT_TABLES.has(table) && !SHARED_TABLES.has(table)) {
    return { select: () => stubQuery(ok([])), insert: () => stubQuery(fail(NOT_READY_MESSAGE)), upsert: () => stubQuery(fail(NOT_READY_MESSAGE)), update: () => stubQuery(fail(NOT_READY_MESSAGE)), delete: () => stubQuery(fail(NOT_READY_MESSAGE)) };
  }
  const qb = real();
  const locked = () => stubQuery(fail(VIEW_ONLY_MESSAGE));
  if (SHARED_TABLES.has(table)) return { select: (...a: any[]) => qb.select(...a), insert: locked, upsert: locked, update: locked, delete: locked };
  const col = isClients ? "id" : "client_id";
  return {
    select: (...a: any[]) => qb.select(...a).eq(col, scope.clientId),
    insert: (rows: any, o?: any) => (scope.readOnly || isClients ? locked() : qb.insert(withClient(rows, scope.clientId), o)),
    upsert: (rows: any, o?: any) => (scope.readOnly || isClients ? locked() : qb.upsert(withClient(rows, scope.clientId), o)),
    update: (v: any, o?: any) => (scope.readOnly ? locked() : qb.update(v, o).eq(col, scope.clientId)),
    delete: (o?: any) => (scope.readOnly || isClients ? locked() : qb.delete(o).eq(col, scope.clientId)),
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

let installed = false;
/** Patches the app's Supabase client once (main.tsx). Inert unless a firm account is open. */
export function installAccountScope(client: any) {
  if (installed) return;
  installed = true;
  const from = client.from.bind(client);
  const rpc = client.rpc.bind(client);
  client.from = (table: string) => (current ? scopedFrom(current, table, () => from(table)) : from(table));
  client.rpc = (fn: string, args?: Record<string, unknown>, opts?: unknown) => {
    if (!current) return rpc(fn, args, opts);
    if (!FIRM_RPCS.has(fn)) return stubQuery(ok(null));
    return rpc(fn, { ...(args || {}), p_client_id: current.clientId }, opts);
  };
  if (typeof window !== "undefined" && window.history) {
    const h = window.history;
    const push = h.pushState.bind(h);
    const replace = h.replaceState.bind(h);
    h.pushState = (data: any, unused: string, url?: string | URL | null) => push(data, unused, rewriteUrl(url) as any);
    h.replaceState = (data: any, unused: string, url?: string | URL | null) => replace(data, unused, rewriteUrl(url) as any);
  }
  const fns = client.functions;
  const invoke = fns.invoke.bind(fns);
  fns.invoke = (name: string, opts?: any) => {
    if (!current) return invoke(name, opts);
    if (!FIRM_FUNCTIONS.has(name)) return Promise.resolve({ data: null, error: { message: NOT_READY_MESSAGE } });
    return invoke(name, { ...(opts || {}), body: { ...((opts && opts.body) || {}), client_id: current.clientId } });
  };
}
