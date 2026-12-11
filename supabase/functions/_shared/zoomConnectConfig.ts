// Settings shared by zoom-connect-start and zoom-connect-callback.

/** Roles that may connect their own Zoom (NewLight staff; never client workspace users). */
export const STAFF_ROLES = ["admin", "operator", "marketing_staff", "support_staff", "project_manager", "service_poc"];

export const PROJECT_ID = "96ff665d-d849-49da-a122-9a12a10d83d9";

// The app's own address. Not SITE_URL: that secret points at the public marketing site, which has no /employee pages.
const APP_URL = "https://newlight-app.com";

/** Sites the browser may be sent back to after Zoom (plus this project's preview addresses, see hostAllowed). */
export function allowedReturnHosts(): string[] {
  return ["newlight-app.com", "www.newlight-app.com", "newlight.lovable.app"];
}

export function fallbackReturnUrl(): string {
  return `${APP_URL}/employee/profile`;
}
