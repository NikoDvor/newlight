// Sample data for demo firms (Dec 14 2026). Fictional people only. Used when a demo firm is activated · Activation Meeting (4)
// and when Discovery Meeting (1) builds a prospect's demo account (supabase/functions/prospect-demo, Dec 17 2026).
// Pure, with no imports, so the browser (src/lib/firmDemoSeed.ts re-exports it) and edge functions share one copy.
type FirmTypeKey = "ria" | "advisor" | "hybrid" | "insurance" | "recruiter" | "agency";

const FAMILIES = ["Harper", "Delgado", "Okafor", "Lindqvist", "Brennan", "Nakamura", "Whitfield", "Castellano", "Abernathy", "Moreau", "Kessler", "Ramirez-Cole", "Thornbury", "Vasquez"];
const FIRST = [["Ellen", "Mark"], ["Rosa", "Luis"], ["Ngozi", "Daniel"], ["Freya", "Anders"], ["Colleen", "Patrick"], ["Aiko", "Kenji"], ["Margaret", "Hal"], ["Gina", "Vince"], ["June", "Robert"], ["Claire", "Henri"], ["Ruth", "Otto"], ["Ana", "Theo"], ["Iris", "Walter"], ["Lucia", "Sam"]];
const CITIES = [["Austin", "TX"], ["Scottsdale", "AZ"], ["Naperville", "IL"], ["Raleigh", "NC"], ["Boise", "ID"], ["Tampa", "FL"], ["Denver", "CO"]];
const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Builds rows (no ids) for one demo firm. `now` is injectable for tests. */
// Recruiter demo (Dec 22 2026): candidates are people (kind "individual"), hiring firms are businesses; placements
// are holdings of kind "placement" (provider = hiring firm, value = salary, premium = fee, renewal = guarantee end).
const CANDIDATES = [["Maya", "Chen"], ["Jordan", "Price"], ["Priya", "Raman"], ["Marcus", "Bell"], ["Elena", "Sokolova"], ["Tyler", "Grant"], ["Aisha", "Bello"], ["Sam", "Whitaker"], ["Lena", "Fischer"], ["Diego", "Ortiz"]];
const ROLES = ["Senior Accountant", "Financial Advisor", "Sales Manager", "Software Engineer", "Operations Manager", "Paraplanner", "Account Executive", "Controller", "Marketing Manager", "Client Service Associate"];
const HIRING = ["Summit Ridge Manufacturing", "Cedar Lane Wealth", "Northgate Health", "Brightline Logistics", "Harbor Point Software"];
function recruiterRows(clientId: string, stages: string[], now: Date) {
  const people = CANDIDATES.map(([f, l], i) => {
    const status = i < 4 ? "client" : i < 9 ? "prospect" : "former";
    const [city, state] = CITIES[i % CITIES.length];
    return {
      client_id: clientId, name: `${f} ${l}`, kind: "individual", status, stage: status === "prospect" ? ["Screened", "Submitted", "Interviewing", "Offer", "Screened"][i - 4] : null,
      primary_email: `${f.toLowerCase()}.${l.toLowerCase()}@example.com`, primary_phone: `(555) 02${String(10 + i).padStart(2, "0")}-${String(2000 + i * 41).slice(-4)}`,
      city, state, value_amount: [24000, 21000, 30000, 36000, 19500, 16000, 27000, 33000, 25500, 12000][i], source: ["LinkedIn", "Referral", "Job board", "Website", "LinkedIn"][i % 5],
      last_contact_at: new Date(now.getTime() - [6, 40, 15, 100, 3, 9, 21, 2, 30, 200][i] * DAY).toISOString(), last_review_at: null, review_every_months: 3, tags: [ROLES[i]], external_source: "demo",
    };
  });
  const firms = HIRING.map((name, i) => {
    const [city, state] = CITIES[(i + 2) % CITIES.length];
    return {
      client_id: clientId, name, kind: "business", status: i < 3 ? "client" : "prospect", stage: i < 3 ? null : stages[Math.min(i - 2, stages.length - 2)],
      primary_email: `hiring@${name.toLowerCase().replace(/[^a-z]+/g, "")}.example.com`, primary_phone: `(555) 03${String(10 + i).padStart(2, "0")}-${String(3000 + i * 53).slice(-4)}`,
      city, state, value_amount: i < 3 ? [75000, 51000, 36000][i] : null, source: ["Cold call", "Referral", "LinkedIn", "Cold call", "Website"][i],
      last_contact_at: new Date(now.getTime() - [12, 35, 95, 4, 20][i] * DAY).toISOString(), last_review_at: new Date(now.getTime() - [80, 100, 150, 0, 0][i] * DAY).toISOString(), review_every_months: 3, tags: ["Hiring firm"], external_source: "demo",
    };
  });
  return { households: [...people, ...firms] };
}
function recruiterChildRows(clientId: string, hh: { id: string; name: string; status: string }[], now: Date) {
  const members: any[] = []; const holdings: any[] = []; const monitor: any[] = [];
  const firms = hh.filter((h) => HIRING.includes(h.name));
  hh.filter((h) => !HIRING.includes(h.name)).forEach((h, i) => {
    members.push({ client_id: clientId, household_id: h.id, full_name: h.name, relationship: "primary", birth_date: null });
    if (h.status !== "client") return;
    const start = new Date(now.getTime() - [20, 75, 130, 45][i % 4] * DAY);
    const guaranteeEnd = new Date(start.getTime() + 90 * DAY);
    const salary = [120000, 105000, 150000, 180000][i % 4];
    holdings.push({ client_id: clientId, household_id: h.id, kind: "placement", label: ROLES[i], provider: firms[i % Math.max(firms.length, 1)]?.name || "Hiring firm",
      value_amount: salary, premium_amount: Math.round(salary * 0.2), status: guaranteeEnd.getTime() > now.getTime() ? "guarantee" : "complete", opened_at: iso(start), renewal_at: iso(guaranteeEnd) });
  });
  firms.forEach((f) => members.push({ client_id: clientId, household_id: f.id, full_name: `Hiring manager, ${f.name}`, relationship: "primary", birth_date: null }));
  const cand = hh.filter((h) => !HIRING.includes(h.name));
  monitor.push({ client_id: clientId, household_id: cand[0]?.id, kind: "custom", title: "30-day check-in after start", due_at: iso(new Date(now.getTime() + 3 * DAY)) });
  monitor.push({ client_id: clientId, household_id: firms[0]?.id, kind: "custom", title: "Quarterly hiring plan call", due_at: iso(new Date(now.getTime() + 10 * DAY)) });
  return { members, holdings, monitor };
}

export function demoRows(clientId: string, firmType: FirmTypeKey, stages: string[], now = new Date()) {
  if (firmType === "recruiter") return recruiterRows(clientId, stages, now);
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
  if (firmType === "recruiter") return recruiterChildRows(clientId, hh, now);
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
export const DEMO_RECRUITER_DOCS = [
  { title: "Sample – Fee agreement (signed).txt", category: "agreement", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nContingency fee agreement: 20% of first-year base salary, 90-day replacement guarantee." },
  { title: "Sample – Candidate resume.txt", category: "resume", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nCandidate resume (fictional)." },
  { title: "Sample – Offer letter.txt", category: "offer", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nOffer letter summary: role, base pay, start date." },
];
export const DEMO_INSURANCE_DOCS = [
  { title: "Sample – Term life policy.txt", category: "policy", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nPolicy contract summary." },
  { title: "Sample – Needs analysis.txt", category: "planning", body: "SAMPLE DOCUMENT FOR DEMONSTRATION ONLY.\nCoverage needs worksheet." },
];
