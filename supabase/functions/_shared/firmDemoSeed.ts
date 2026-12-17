// Sample data for demo firms (Dec 14 2026). Fictional people only. Used when a demo firm is activated · Activation Meeting (4)
// and when Discovery Meeting (1) builds a prospect's demo account (supabase/functions/prospect-demo, Dec 17 2026).
// Pure, with no imports, so the browser (src/lib/firmDemoSeed.ts re-exports it) and edge functions share one copy.
type FirmTypeKey = "ria" | "advisor" | "hybrid" | "insurance" | "agency";

const FAMILIES = ["Harper", "Delgado", "Okafor", "Lindqvist", "Brennan", "Nakamura", "Whitfield", "Castellano", "Abernathy", "Moreau", "Kessler", "Ramirez-Cole", "Thornbury", "Vasquez"];
const FIRST = [["Ellen", "Mark"], ["Rosa", "Luis"], ["Ngozi", "Daniel"], ["Freya", "Anders"], ["Colleen", "Patrick"], ["Aiko", "Kenji"], ["Margaret", "Hal"], ["Gina", "Vince"], ["June", "Robert"], ["Claire", "Henri"], ["Ruth", "Otto"], ["Ana", "Theo"], ["Iris", "Walter"], ["Lucia", "Sam"]];
const CITIES = [["Austin", "TX"], ["Scottsdale", "AZ"], ["Naperville", "IL"], ["Raleigh", "NC"], ["Boise", "ID"], ["Tampa", "FL"], ["Denver", "CO"]];
const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Builds rows (no ids) for one demo firm. `now` is injectable for tests. */
export function demoRows(clientId: string, firmType: FirmTypeKey, stages: string[], now = new Date()) {
  const ins = firmType === "insurance";
  const households = FAMILIES.slice(0, 13).map((fam, i) => {
    const status = i < 7 ? "client" : i < 12 ? "prospect" : "former";
    const [city, state] = CITIES[i % CITIES.length];
    const value = ins ? [2400, 3600, 1800, 5200, 980, 4100, 2750][i % 7] : [1_250_000, 640_000, 2_800_000, 410_000, 925_000, 3_400_000, 760_000][i % 7];
    return {
      client_id: clientId, name: `The ${fam} Family`, kind: "household", status,
      stage: status === "prospect" ? stages[Math.min(i - 7, stages.length - 2)] : null,
      primary_email: `${FIRST[i][0].toLowerCase()}.${fam.toLowerCase().replace(/[^a-z]/g, "")}@example.com`,
      primary_phone: `(555) 01${String(10 + i).padStart(2, "0")}-${String(1000 + i * 37).slice(-4)}`,
      city, state, value_amount: value, source: ["Referral", "Website", "Google", "Seminar", "LinkedIn"][i % 5],
      last_contact_at: status === "client" ? new Date(now.getTime() - [20, 120, 45, 200, 10, 95, 30][i] * DAY).toISOString() : null,
      last_review_at: status === "client" ? new Date(now.getTime() - [400, 300, 180, 380, 60, 350, 90][i] * DAY).toISOString() : null,
      review_every_months: 12, external_source: "demo",
    };
  });
  return { households };
}

/** Rows that need household ids, built after households are inserted. */
export function demoChildRows(clientId: string, firmType: FirmTypeKey, hh: { id: string; name: string; status: string }[], now = new Date()) {
  const ins = firmType === "insurance";
  const hybrid = firmType === "hybrid";
  const members: any[] = []; const holdings: any[] = []; const monitor: any[] = [];
  hh.forEach((h, i) => {
    const fam = h.name.replace(/^The | Family$/g, "");
    const [a, b] = FIRST[i % FIRST.length];
    // Birthdays: a few land in the next two weeks; one turns 73, one turns 65 soon.
    const soon = new Date(now.getTime() + (5 + i) * DAY);
    const birthYear = i === 0 ? now.getUTCFullYear() - 73 : i === 2 ? now.getUTCFullYear() - 65 : 1950 + ((i * 7) % 35);
    const dob = i < 4 ? `${birthYear}-${iso(soon).slice(5)}` : `${birthYear}-0${(i % 9) + 1}-1${i % 9}`;
    members.push({ client_id: clientId, household_id: h.id, full_name: `${a} ${fam}`, relationship: "primary", birth_date: dob });
    members.push({ client_id: clientId, household_id: h.id, full_name: `${b} ${fam}`, relationship: "spouse", birth_date: `${birthYear + 2}-11-0${(i % 8) + 1}` });
    if (h.status !== "client") return;
    if (!ins) {
      holdings.push({ client_id: clientId, household_id: h.id, kind: "account", label: "Joint brokerage", provider: "Schwab", number_last4: String(4100 + i * 17).slice(-4), value_amount: 300000 + i * 85000, status: "active" });
      holdings.push({ client_id: clientId, household_id: h.id, kind: "account", label: "Rollover IRA", provider: "Fidelity", number_last4: String(7200 + i * 31).slice(-4), value_amount: 220000 + i * 64000, status: "active" });
    }
    if (ins || hybrid) {
      const renew = new Date(now.getTime() + (i % 3 === 0 ? 25 : 200) * DAY);
      holdings.push({ client_id: clientId, household_id: h.id, kind: "policy", label: ["20-year term life", "Whole life", "Fixed indexed annuity", "Disability income"][i % 4], provider: ["Protective", "MassMutual", "Allianz", "Guardian"][i % 4],
        number_last4: String(5300 + i * 13).slice(-4), value_amount: [750000, 250000, 180000, 60000][i % 4], premium_amount: [62, 310, 0, 145][i % 4] * 12,
        status: ["in_force", "in_force", "issued", "underwriting"][i % 4], renewal_at: iso(renew) });
    }
  });
  monitor.push({ client_id: clientId, household_id: hh[1]?.id, kind: "custom", title: "Check beneficiary designations after the new grandchild", due_at: iso(new Date(now.getTime() + 7 * DAY)) });
  monitor.push({ client_id: clientId, household_id: hh[4]?.id, kind: "custom", title: "Send year-end tax checklist", due_at: iso(new Date(now.getTime() + 12 * DAY)) });
  if (ins) {
    [0, 1].forEach((k) => holdings.push({ client_id: clientId, household_id: hh[8 + k].id, kind: "policy", label: k ? "Final expense" : "20-year term life", provider: "Mutual of Omaha", value_amount: k ? 25000 : 500000, premium_amount: k ? 780 : 540, status: k ? "quote" : "application" }));
  }
  return { members, holdings, monitor };
}

export const DEMO_DOCS = [
  { title: "Sample – Advisory agreement (signed).txt", category: "agreement", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nAdvisory agreement between the firm and the client household." },
  { title: "Sample – Q3 statement.txt", category: "statement", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nQuarterly account statement." },
  { title: "Sample – Financial plan summary.txt", category: "planning", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nOne-page plan: goals, recommendations, next steps." },
];
export const DEMO_INSURANCE_DOCS = [
  { title: "Sample – Term life policy.txt", category: "policy", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nPolicy contract summary." },
  { title: "Sample – Needs analysis.txt", category: "planning", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nCoverage needs worksheet." },
];
