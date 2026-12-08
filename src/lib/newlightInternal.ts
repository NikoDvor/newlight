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
 * NewLight's own system is moving out of the "NewLight Internal" sub-account to admin-owned rows
 * (client_id IS NULL), Dec 2026. During the move a NewLight query must see both: admin-owned rows and
 * rows still carrying the internal id. Use .or(clientScope(id)) instead of .eq("client_id", id).
 */
export const NEWLIGHT_SCOPE_FILTER = `client_id.is.null,client_id.eq.${NEWLIGHT_INTERNAL_CLIENT_ID}`;

/** Filter for .or(): one client's rows, or NewLight's own rows (admin-owned + legacy internal). Replaces .eq("client_id", id). */
export function clientScope(clientId: string | null | undefined): string {
  return isNewLightInternal(clientId) ? NEWLIGHT_SCOPE_FILTER : `client_id.eq.${clientId}`;
}

/** The client_id to store on a new row: null (admin-owned) for NewLight's own system, else the client's id. */
export function ownerClientId(clientId: string | null | undefined): string | null {
  return isNewLightInternal(clientId) || !clientId ? null : clientId;
}
