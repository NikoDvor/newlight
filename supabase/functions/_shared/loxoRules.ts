// Loxo (Dec 29 2026, Niko): what the app keeps from a connected Loxo account — just enough to say "Already in Loxo"
// on a Dialer lead. Pure; tested in src/test/loxoRules.test.ts.
// API: https://{domain}/api/{agency_slug}/people | /companies, Authorization: Bearer <key>, scroll_id pagination.
export const nameKey = (s?: unknown) => String(s ?? "").toLowerCase().replace(/\b(llc|inc|lp|ltd|group|the|co)\b/g, "").replace(/[^a-z0-9]/g, "") || null;
export const phone10 = (s?: unknown) => { const d = String(s ?? "").replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : null; };

export function loxoBase(domain: string | null | undefined, slug: string): string {
  const d = String(domain || "app.loxo.co").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d)) throw new Error("bad domain");
  const s = String(slug || "").trim();
  if (!/^[a-z0-9_-]{2,80}$/i.test(s)) throw new Error("bad agency slug");
  return `https://${d}/api/${encodeURIComponent(s)}`;
}

/** The list in a Loxo page, whatever key it comes under. */
export function pageItems(body: any, kind: "people" | "companies"): any[] {
  if (Array.isArray(body)) return body;
  for (const k of [kind, "results", "data", "items"]) if (Array.isArray(body?.[k])) return body[k];
  return [];
}

export function personRow(p: any) {
  const id = p?.id ?? p?.person_id; if (id == null) return null;
  const name = String(p?.name || [p?.first_name, p?.last_name].filter(Boolean).join(" ") || "").trim() || null;
  const email = (Array.isArray(p?.emails) ? p.emails[0]?.value ?? p.emails[0]?.email ?? p.emails[0] : p?.email) || null;
  const phone = (Array.isArray(p?.phones) ? p.phones[0]?.value ?? p.phones[0]?.number ?? p.phones[0] : p?.phone) || null;
  return { kind: "person" as const, external_id: String(id), name, name_key: nameKey(name), email: email ? String(email).toLowerCase().slice(0, 200) : null, phone10: phone10(phone) };
}
export function companyRow(c: any) {
  const id = c?.id ?? c?.company_id; if (id == null) return null;
  const name = String(c?.name || "").trim() || null;
  return { kind: "company" as const, external_id: String(id), name, name_key: nameKey(name), email: null, phone10: phone10(c?.phone ?? c?.phones?.[0]?.value) };
}
