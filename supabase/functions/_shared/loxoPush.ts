// App → Loxo (Dec 31 2026, Niko: the app is the master copy; its changes go into Mike's Loxo). Pure — tested in
// src/test/loxoPush.test.ts; network calls live in crm-hub/index.ts (Loxo API: form-encoded person[...] /
// company[...] / person_event[...], Authorization: Bearer <key>).
// Safety: we only ADD to Loxo — create a person (or company) that isn't there yet, and log activities on it.
// We never overwrite or delete anything Mike typed in Loxo. Existing records are found first by email, phone, then name.
import { nameKey, phone10 } from "./loxoRules.ts";

export interface LoxoName { kind: "person" | "company"; external_id: string; name_key: string | null; email: string | null; phone10: string | null }
export interface LeadLike {
  id: string; owner_name?: string | null; business_name?: string | null; email?: string | null; phone?: string | null;
  owner_direct_phone?: string | null; city?: string | null; state?: string | null; signal_lane?: string | null;
  pipeline_stage?: string | null; status?: string | null; dead_at?: string | null; dead_stage?: string | null; dead_reason?: string | null; website?: string | null;
}

const t = (v: unknown) => { const s = String(v ?? "").trim(); return s || null; };
export const isCandidate = (l: LeadLike) => l.signal_lane === "candidate";
/** The person we put in Loxo: the candidate themself, or the hiring firm's contact (owner / decision maker). */
export const personName = (l: LeadLike) => t(l.owner_name) || (isCandidate(l) ? t(l.business_name) : null);

/** An existing Loxo person for this lead (email, then phone, then exact name), else null. */
export function matchPerson(names: LoxoName[], l: LeadLike): string | null {
  const people = names.filter((n) => n.kind === "person");
  const em = t(l.email)?.toLowerCase();
  if (em) { const m = people.find((n) => n.email && n.email.toLowerCase() === em); if (m) return m.external_id; }
  for (const p of [l.owner_direct_phone, l.phone]) { const d = phone10(p); if (d) { const m = people.find((n) => n.phone10 === d); if (m) return m.external_id; } }
  const k = nameKey(personName(l));
  if (k && k.length >= 6) { const hits = people.filter((n) => n.name_key === k); if (hits.length === 1) return hits[0].external_id; }
  return null;
}
/** An existing Loxo company for a hiring-firm lead (exact name). */
export function matchCompany(names: LoxoName[], l: LeadLike): string | null {
  if (isCandidate(l)) return null;
  const k = nameKey(l.business_name);
  if (!k) return null;
  const hits = names.filter((n) => n.kind === "company" && n.name_key === k);
  return hits.length === 1 ? hits[0].external_id : null;
}

/** Form fields for a new Loxo person. Null when there's no name to file it under. */
export function personForm(l: LeadLike): [string, string][] | null {
  const name = personName(l);
  if (!name) return null;
  const f: [string, string][] = [["person[name]", name]];
  const em = t(l.email); if (em) f.push(["person[email]", em.toLowerCase()]);
  const ph = t(l.owner_direct_phone) || t(l.phone); if (ph) f.push(["person[phone]", ph]);
  const co = t(l.business_name); if (co && co !== name) f.push(["person[company]", co]);
  const loc = [t(l.city), t(l.state)].filter(Boolean).join(", "); if (loc) f.push(["person[location]", loc]);
  return f;
}
export function companyForm(l: LeadLike): [string, string][] | null {
  const n = t(l.business_name);
  if (!n || isCandidate(l)) return null;
  const f: [string, string][] = [["company[name]", n]];
  const w = t(l.website); if (w) f.push(["company[url]", w]);
  return f;
}

/** Pick Loxo activity types once: a "call" type for call outcomes and a note-like type for everything else. */
export function pickActivityTypes(list: { id: number | string; name?: string | null }[]): { call: string | null; note: string | null } {
  const by = (re: RegExp) => list.find((x) => re.test(String(x?.name || "")))?.id;
  const call = by(/^(outbound )?call\b|phone call|^call$/i) ?? by(/call/i);
  const note = by(/^note$|\bnote\b/i) ?? by(/comment|log/i) ?? call;
  return { call: call != null ? String(call) : null, note: note != null ? String(note) : null };
}

/** The activity note we log in Loxo for an app event. */
export function eventNote(ev: string, l: LeadLike, extra: { when?: string | null; outcome?: string | null } = {}): string {
  const who = isCandidate(l) ? "Advisor" : "Hiring firm";
  if (ev === "lead.booked") return `NewLight app · ${who}: meeting booked${extra.when ? ` for ${extra.when}` : ""} (stage ${String(l.pipeline_stage || "warm")}).`;
  if (ev === "lead.won") return `NewLight app · ${who}: ${isCandidate(l) ? "placed" : "won (fee agreement signed + first payment)"}.`;
  if (ev === "lead.lost") return `NewLight app · ${who}: lost${l.dead_stage ? ` at ${l.dead_stage}` : ""}${l.dead_reason ? ` — ${l.dead_reason}` : ""}.`;
  if (ev === "call.logged") return `NewLight app · Call: ${extra.outcome || "logged"}.`;
  return `NewLight app · ${ev}`;
}
export const toForm = (f: [string, string][]) => { const p = new URLSearchParams(); f.forEach(([k, v]) => p.append(k, v)); return p.toString(); };
