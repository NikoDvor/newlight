/**
 * NewLight's own system runs in admin: admin-owned rows (client_id IS NULL). The archived
 * "NewLight Internal" sub-account is no longer read; its id is only a token for "NewLight's own system".
 */
export const NEWLIGHT_INTERNAL_CLIENT_ID = "00000000-0000-0000-0000-0000000000ff";
export const NEWLIGHT_SCOPE_FILTER = "client_id.is.null";

/** For .or(): NewLight's admin-owned rows when id is null/the token, else that client's rows. */
export function clientScope(clientId: string | null | undefined): string {
  return !clientId || clientId === NEWLIGHT_INTERNAL_CLIENT_ID ? NEWLIGHT_SCOPE_FILTER : `client_id.eq.${clientId}`;
}
