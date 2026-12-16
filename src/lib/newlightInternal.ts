import { getAccountScope } from "@/lib/accountScope";

export const NEWLIGHT_INTERNAL_CLIENT_ID = "00000000-0000-0000-0000-0000000000ff";
export const NEWLIGHT_INTERNAL_CLIENT_NAME = "NewLight Internal";

export function isNewLightInternal(clientId: string | null | undefined): boolean {
  return clientId === NEWLIGHT_INTERNAL_CLIENT_ID;
}
/** Internal training / practice workspaces (e.g. "NewLight Account"). Always shown in the admin
 *  workspace switcher, never counted as paying clients. */
export const NEWLIGHT_DEMO_CLIENT_IDS = ["6e1a0c00-0000-4000-8000-00000000a001"];
/** PostgREST "in" list for excluding the training workspaces from NewLight-wide totals. */
export const DEMO_CLIENTS_FILTER = `(${NEWLIGHT_DEMO_CLIENT_IDS.join(",")})`;

/**
 * NewLight's own system runs in admin: its rows are admin-owned (client_id IS NULL). The old
 * "NewLight Internal" sub-account is archived and no longer read. In code, NEWLIGHT_INTERNAL_CLIENT_ID is
 * only a token meaning "NewLight's own system" — clientScope()/ownerClientId() turn it into client_id NULL.
 * Use .or(clientScope(id)) instead of .eq("client_id", id).
 */
export const NEWLIGHT_SCOPE_FILTER = "client_id.is.null";

/** Filter for .or(): one client's rows, or NewLight's own (admin-owned) rows. Replaces .eq("client_id", id). */
export function clientScope(clientId: string | null | undefined): string {
  // Inside a firm account (Dec 16 2026) "NewLight's own rows" means the firm's own rows.
  const scope = getAccountScope();
  if (scope) return `client_id.eq.${scope.clientId}`;
  return isNewLightInternal(clientId) ? NEWLIGHT_SCOPE_FILTER : `client_id.eq.${clientId}`;
}

/** The client_id to store on a new row: null (admin-owned) for NewLight's own system, else the client's id. */
export function ownerClientId(clientId: string | null | undefined): string | null {
  const scope = getAccountScope();
  if (scope) return scope.clientId;
  return isNewLightInternal(clientId) || !clientId ? null : clientId;
}
