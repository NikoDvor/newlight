// Firm lead sources (Dec 15 2026): official public data only. Shared by firm-lead-finder (on demand) and
// firm-lead-autopilot (nightly top-up). Business leads only; no personal cell-phone lookups, no site scraping.
// deno-lint-ignore-file no-explicit-any
const pick = (o: any, keys: string[]) => { for (const k of keys) if (o?.[k] != null && String(o[k]).trim() !== "") return String(o[k]).trim(); return ""; };
export const digits = (p?: string) => { const d = (p || "").replace(/\D/g, ""); return d.length === 11 && d.startsWith("1") ? d.slice(1) : d; };

export interface Lead { external_id: string; business_name: string; contact_name: string; title: string; phone: string; address: string; city: string; state: string; zip: string; data: any }

export async function npi(f: any): Promise<Lead[]> {
  const out: Lead[] = [];
  const zips: string[] = String(f.zips || "").split(",").map((z: string) => z.trim()).filter(Boolean);
  const searches = zips.length ? zips.map((z) => ({ postal_code: z })) : [{ city: f.city || "" }];
  for (const s of searches.slice(0, 20)) {
    for (let skip = 0; skip < Math.min(Number(f.max) || 200, 1200); skip += 200) {
      const q = new URLSearchParams({ version: "2.1", limit: "200", skip: String(skip), state: (f.state || "").toUpperCase(), ...(f.specialty ? { taxonomy_description: f.specialty } : {}), ...s });
      if (f.org_only) q.set("enumeration_type", "NPI-2");
      const r = await fetch(`https://npiregistry.cms.hhs.gov/api/?${q}`);
      if (!r.ok) break;
      const j = await r.json();
      const rows = j.results || [];
      for (const x of rows) {
        const loc = (x.addresses || []).find((a: any) => a.address_purpose === "LOCATION") || (x.addresses || [])[0] || {};
        const b = x.basic || {};
        const tax = (x.taxonomies || []).find((t: any) => t.primary) || (x.taxonomies || [])[0] || {};
        const person = [b.first_name, b.last_name].filter(Boolean).join(" ");
        out.push({
          external_id: String(x.number), business_name: b.organization_name || (person ? `${person}${b.credential ? ", " + b.credential : ""}` : ""),
          contact_name: b.authorized_official_first_name ? `${b.authorized_official_first_name} ${b.authorized_official_last_name || ""}`.trim() : person,
          title: tax.desc || "", phone: loc.telephone_number || "", address: [loc.address_1, loc.address_2].filter(Boolean).join(", "),
          city: loc.city || "", state: loc.state || "", zip: String(loc.postal_code || "").slice(0, 5), data: { npi: x.number, specialty: tax.desc, type: x.enumeration_type },
        });
      }
      if (rows.length < 200) break;
    }
  }
  return out;
}

export const SOS: Record<string, { url: string; date: string[]; id: string[]; name: string[]; city: string[]; zip: string[]; addr: string[]; agent: string[] }> = {
  CO: { url: "https://data.colorado.gov/resource/4ykn-tg5h.json", date: ["entityformdate"], id: ["entityid"], name: ["entityname"], city: ["principalcity"], zip: ["principalzipcode"], addr: ["principaladdress1"], agent: ["agentfirstname", "agentorganizationname"] },
  // Dec 23 2026: New York (active corporations) and Oregon (active businesses), both public Socrata datasets.
  NY: { url: "https://data.ny.gov/resource/n9v6-gdp6.json", date: ["initial_dos_filing_date"], id: ["dos_id"], name: ["current_entity_name"], city: ["dos_process_city"], zip: ["dos_process_zip"], addr: ["dos_process_address_1"], agent: ["dos_process_name"] },
  OR: { url: "https://data.oregon.gov/resource/tckn-sxa6.json", date: ["registry_date"], id: ["registry_number"], name: ["business_name"], city: ["city"], zip: ["zip"], addr: ["address"], agent: [] },
  CT: { url: "https://data.ct.gov/resource/n7gp-d28j.json", date: ["date_registration"], id: ["accountnumber", "id"], name: ["name"], city: ["billingcity", "mailing_city"], zip: ["billingpostalcode", "mailing_zip"], addr: ["billingstreet", "mailing_address"], agent: [] },
};
export async function sos(f: any): Promise<Lead[]> {
  const st = String(f.sos_state || "").toUpperCase();
  const cfg = SOS[st];
  if (!cfg) throw new Error(`New business filings aren't available for ${st || "that state"} yet.`);
  const since = (f.since || new Date(Date.now() - 30 * 86400000).toISOString()).slice(0, 10);
  const q = new URLSearchParams({ $limit: String(Math.min(Number(f.max) || 200, 1000)), $order: `${cfg.date[0]} DESC`, $where: `${cfg.date[0]} >= '${since}'` });
  const r = await fetch(`${cfg.url}?${q}`);
  if (!r.ok) throw new Error(`${st} registry returned ${r.status}`);
  const rows: any[] = await r.json();
  const city = String(f.city || "").toLowerCase();
  return rows.filter((x) => !city || pick(x, cfg.city).toLowerCase() === city).map((x) => ({
    external_id: pick(x, cfg.id) || pick(x, cfg.name), business_name: pick(x, cfg.name), contact_name: pick(x, cfg.agent), title: "Registered agent",
    phone: "", address: pick(x, cfg.addr), city: pick(x, cfg.city), state: st, zip: pick(x, cfg.zip).slice(0, 5), data: { formed: pick(x, cfg.date), raw_type: x.entitytype || x.business_type || x.entity_type || "" },
  }));
}


// ── Dec 26 2026 (Niko · cold lists): companies that just raised money (SEC Form D), from EDGAR's latest-filings feed.
// Each filing's primary_doc.xml has the issuer's address, phone and executives. Business numbers only.
// SEC asks for a contact in the User-Agent: set the SEC_USER_AGENT secret (e.g. "NewLight <contact>").
const secUA = () => ({ "User-Agent": (globalThis as any).Deno?.env?.get("SEC_USER_AGENT") || "NewLight lead finder" });
const unent = (v: string) => v.replace(/&amp;/g, "&").replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const tag = (xml: string, name: string) => unent(xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1]?.trim() || "");
export function parseFormD(xml: string, accession: string): Lead | null {
  const issuer = xml.match(/<primaryIssuer>[\s\S]*?<\/primaryIssuer>/)?.[0] || "";
  const name = tag(issuer, "entityName");
  if (!name) return null;
  const person = xml.match(/<relatedPersonInfo>[\s\S]*?<\/relatedPersonInfo>/)?.[0] || "";
  const amount = tag(xml, "totalAmountSold") || tag(xml, "totalOfferingAmount");
  const industry = tag(xml, "industryGroupType");
  if (/pooled investment fund/i.test(industry)) return null;   // fund vehicles (SPVs, LPs) aren't businesses to call
  const clean = (v: string) => (/^n\/?a\b/i.test(v) ? "" : v);
  return {
    external_id: accession, business_name: name, contact_name: [clean(tag(person, "firstName")), clean(tag(person, "lastName"))].filter(Boolean).join(" "),
    title: tag(person, "relationship") || "Executive", phone: tag(issuer, "issuerPhoneNumber"), address: [tag(issuer, "street1"), tag(issuer, "street2")].filter(Boolean).join(", "),
    city: tag(issuer, "city"), state: tag(issuer, "stateOrCountry"), zip: tag(issuer, "zipCode").slice(0, 5),
    data: { form: "D", industry, amount_sold: amount, filed: tag(xml, "signatureDate"), trigger: `Raised money (Form D${amount && /^\d+$/.test(amount) && Number(amount) > 0 ? `, $${Number(amount).toLocaleString()}` : ""})` },
  };
}
export async function formD(f: any): Promise<Lead[]> {
  const want = String(f.state || "").toUpperCase();
  const feed = await fetch("https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=D&company=&dateb=&owner=include&count=100&output=atom", { headers: secUA() });
  if (!feed.ok) return [];
  const atom = await feed.text();
  const links = [...atom.matchAll(/<link[^>]+href="([^"]+-index\.htm)"/g)].map((m) => m[1]).slice(0, Math.min((Number(f.max) || 40) * 2, 80));
  const out: Lead[] = [];
  for (const href of links) {
    const base = href.replace(/[^/]+-index\.htm$/, "");
    const acc = href.match(/(\d{10}-\d{2}-\d{6})/)?.[1] || href;
    const r = await fetch(`${base}primary_doc.xml`, { headers: secUA() }).catch(() => null);
    if (!r?.ok) continue;
    const lead = parseFormD(await r.text(), acc);
    if (lead && (!want || lead.state === want)) out.push(lead);
    await new Promise((res) => setTimeout(res, 120));   // stay well under SEC's 10 requests a second
  }
  return out;
}
