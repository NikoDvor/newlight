/**
 * NewLight's own system is moving out of the "NewLight Internal" sub-account to admin-owned rows
 * (client_id IS NULL), Dec 2026. Filters here see both during the move.
 */
export const NEWLIGHT_INTERNAL_CLIENT_ID = "00000000-0000-0000-0000-0000000000ff";
export const NEWLIGHT_SCOPE_FILTER = `client_id.is.null,client_id.eq.${NEWLIGHT_INTERNAL_CLIENT_ID}`;

/** For .or(): NewLight's rows (admin-owned or legacy internal) when id is null/internal, else that client's rows. */
export function clientScope(clientId: string | null | undefined): string {
  return !clientId || clientId === NEWLIGHT_INTERNAL_CLIENT_ID ? NEWLIGHT_SCOPE_FILTER : `client_id.eq.${clientId}`;
}
