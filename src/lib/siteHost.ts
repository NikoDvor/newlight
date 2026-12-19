/**
 * Client websites on the client's own domain (Dec 18 2026, Niko). When the app is opened on a domain that isn't one
 * of NewLight's, it shows that client's published website instead of the app. The domain is matched against
 * website_sites.custom_domain (readable by visitors only for published sites). Pure; tested in src/test/siteHost.test.ts.
 * Setup per client: their domain's DNS points at the app, and the domain is added once in Lovable's domain settings.
 */
const APP_HOSTS = new Set(["newlight-app.com", "www.newlight-app.com", "localhost", "127.0.0.1"]);
export function isAppHost(host: string): boolean {
  const h = host.toLowerCase().replace(/:\d+$/, "");
  return APP_HOSTS.has(h) || /\.(lovable\.app|lovableproject\.com|lovable\.dev)$/.test(h) || h === "";
}
/** "www.summitwealth.com" and "summitwealth.com" are the same site. */
export const bareDomain = (host: string) => host.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/:\d+$/, "").replace(/^www\./, "");
export const domainVariants = (d: string) => { const b = bareDomain(d); return [b, `www.${b}`, `https://${b}`, `https://www.${b}`]; };
