// Universal CRM hub (Dec 23 2026, Niko). The firm's own records (firm_households, firm_nl_bdr_leads) stay the master copy.
// Every connected CRM gets an adapter that maps one Canonical record ↔ that CRM's fields, so adding a CRM = one adapter.
// NewLight-only tables keep the identity map (crm_sync_links) and the log (crm_sync_log); firms never see them.
// Pure — tested in src/test/crmHub.test.ts. Network calls live in crm-hub/index.ts.
import type { FeedRow } from "./crmFeedRules.ts";

export type Provider = "wealthbox" | "hubspot" | "pipedrive" | "webhook";
export const PROVIDERS: Provider[] = ["wealthbox", "hubspot", "pipedrive", "webhook"];
export const PROVIDER_INFO: Record<Provider, { label: string; tokenHelp: string; pull: boolean; push: boolean; needs?: string }> = {
  wealthbox: { label: "Wealthbox", tokenHelp: "Wealthbox → Settings → API Access → Create access token", pull: true, push: true },
  hubspot: { label: "HubSpot", tokenHelp: "HubSpot → Settings → Integrations → Private apps → Create (scopes: crm.objects.contacts.read and .write) → Access token", pull: true, push: true },
  pipedrive: { label: "Pipedrive", tokenHelp: "Pipedrive → Personal preferences → API → Your personal API token", pull: true, push: true, needs: "company_domain" },
  webhook: { label: "Any other CRM (Zapier / Make / webhook)", tokenHelp: "Paste the webhook URL from Zapier (Catch Hook), Make or your CRM. NewLight posts every change there, signed.", pull: false, push: true, needs: "url" },
};

/** One record in the shape every adapter speaks. */
export interface Canonical {
  local_id: string; kind: "household" | "lead";
  name: string; first_name: string | null; last_name: string | null;
  email: string | null; phone: string | null; company: string | null;
  city: string | null; state: string | null; zip: string | null;
  stage: "prospect" | "client" | "former" | "lead" | "won" | "lost";
  notes: string | null; updated_at: string | null;
}

const t = (v: unknown) => { const s = String(v ?? "").trim(); return s || null; };
export function splitName(n: string | null | undefined): { first: string | null; last: string | null } {
  const parts = String(n || "").replace(/^the\s+/i, "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { first: null, last: null };
  if (parts.length === 1) return { first: parts[0], last: null };
  return { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}

/** Local row → Canonical. */
export function fromHousehold(h: any): Canonical {
  const { first, last } = splitName(h.kind === "business" ? null : h.name);
  return {
    local_id: h.id, kind: "household", name: h.name, first_name: first, last_name: last,
    email: t(h.primary_email)?.toLowerCase() || null, phone: t(h.primary_phone), company: h.kind === "business" ? h.name : null,
    city: t(h.city), state: t(h.state), zip: null,
    stage: h.status === "client" ? "client" : h.status === "former" ? "former" : "prospect", notes: t(h.notes), updated_at: h.updated_at || null,
  };
}
export function fromLead(l: any): Canonical {
  const person = t(l.owner_name) || t(l.business_name) || "Lead";
  const { first, last } = splitName(person);
  const st = String(l.status || "").toLowerCase(); const stage = String(l.pipeline_stage || "").toLowerCase();
  return {
    local_id: l.id, kind: "lead", name: person, first_name: first, last_name: last,
    email: t(l.email)?.toLowerCase() || null, phone: t(l.phone), company: t(l.business_name) !== person ? t(l.business_name) : null,
    city: t(l.city), state: t(l.state), zip: null,
    stage: stage === "won" || st === "won" ? "won" : l.dead_at ? "lost" : "lead", notes: t(l.customer_notes), updated_at: l.updated_at || null,
  };
}

/* ── Adapters: Canonical → CRM payload ── */
export function toHubspot(c: Canonical) {
  const lc = c.stage === "client" || c.stage === "won" ? "customer" : c.stage === "former" ? "other" : c.kind === "lead" ? "lead" : "opportunity";
  return { properties: clean({ firstname: c.first_name, lastname: c.last_name || (c.first_name ? null : c.name), email: c.email, phone: c.phone, company: c.company, city: c.city, state: c.state, zip: c.zip, lifecyclestage: lc }) };
}
export function toPipedrive(c: Canonical) {
  return clean({ name: c.name, email: c.email ? [{ value: c.email, primary: true }] : undefined, phone: c.phone ? [{ value: c.phone, primary: true }] : undefined });
}
export function toWealthbox(c: Canonical) {
  const type = c.stage === "client" || c.stage === "won" ? "Client" : c.stage === "former" ? "Past Client" : "Prospect";
  return clean({
    first_name: c.first_name || c.name, last_name: c.last_name, contact_type: type,
    email_addresses: c.email ? [{ address: c.email, principal: true, kind: "Work" }] : undefined,
    phone_numbers: c.phone ? [{ address: c.phone, principal: true, kind: "Work" }] : undefined,
    street_addresses: c.city || c.state ? [{ city: c.city, state: c.state, principal: true, kind: "Work" }] : undefined,
    company_name: c.company,
  });
}
export function toWebhook(c: Canonical, event: string) { return { event, source: "newlight", record: c }; }

/* ── Adapters: CRM record → book row (fed to firm_crm_feed_apply, same as CSV imports) ── */
export function hubspotRow(r: any): FeedRow | null {
  const p = r?.properties || {};
  const name = [p.firstname, p.lastname].filter(Boolean).join(" ").trim() || t(p.company) || t(p.email);
  if (!name || !r?.id) return null;
  const lc = String(p.lifecyclestage || "");
  return { name, email: t(p.email)?.toLowerCase() || null, phone: t(p.phone), city: t(p.city), state: t(p.state), status: lc === "customer" ? "client" : "prospect", value_amount: null, external_id: `hs:${r.id}`, notes: null };
}
export function pipedriveRow(r: any): FeedRow | null {
  const name = t(r?.name);
  if (!name || !r?.id) return null;
  const pick = (a: any[]) => t((a || []).find((x: any) => x?.primary)?.value || (a || [])[0]?.value);
  return { name, email: pick(r.email)?.toLowerCase() || null, phone: pick(r.phone), city: null, state: null, status: "prospect", value_amount: null, external_id: `pd:${r.id}`, notes: null };
}

/** Create or update: we update when the identity map has a remote id for this record, else create. */
export const planPush = (link: { remote_id: string | null; hash: string | null } | null, hash: string) =>
  link?.remote_id ? (link.hash === hash ? "skip" : "update") : "create";

/** Stable fingerprint of what we'd send, so unchanged records aren't pushed again. */
export function fingerprint(c: Canonical): string {
  const { updated_at: _u, ...rest } = c;
  return JSON.stringify(rest);
}
/** Webhook / config URLs must be public https (no internal hosts). */
export function safeHttpsUrl(u: unknown): string | null {
  try {
    const x = new URL(String(u || "").trim());
    if (x.protocol !== "https:") return null;
    if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.0\.0\.0|\[)/i.test(x.hostname) || x.hostname.endsWith(".internal") || x.hostname.endsWith(".local")) return null;
    return x.toString();
  } catch { return null; }
}
export const cleanDomain = (d: unknown) => { const s = String(d || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\.pipedrive\.com.*$/, "").replace(/[^a-z0-9-]/g, ""); return s.length >= 2 ? s : null; };

function clean<T extends Record<string, unknown>>(o: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== null && v !== undefined && v !== "") out[k] = v;
  return out as T;
}
