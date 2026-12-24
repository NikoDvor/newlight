// Dec 23 2026 (Niko): the workspace switcher lists one Enterprise demo per sub-account type.
// Pure — tested in src/test/demoAccounts.test.ts.
export const DEMO_TYPES = [
  { type: "ria", label: "RIA" },
  { type: "advisor", label: "Advisor" },
  { type: "hybrid", label: "Hybrid" },
  { type: "insurance", label: "Insurance" },
  { type: "recruiter", label: "Recruiter" },
] as const;
export const demoLabel = (t?: string | null) => DEMO_TYPES.find((d) => d.type === t)?.label || "Demo";

/** One account per type, in DEMO_TYPES order: the sales demo first, else any Enterprise demo of that type. */
export function pickDemos<T extends { id: string; firm_type: string | null; sales_demo?: boolean | null; business_name: string }>(rows: T[]): (T & { firm_type: string })[] {
  const out: (T & { firm_type: string })[] = [];
  for (const d of DEMO_TYPES) {
    const of = rows.filter((r) => r.firm_type === d.type).sort((a, b) => Number(!!b.sales_demo) - Number(!!a.sales_demo) || a.business_name.localeCompare(b.business_name));
    if (of[0]) out.push(of[0] as T & { firm_type: string });
  }
  return out;
}

/** The positions each demo can be opened as from the switcher: the salesperson, and for broker-dealer / hybrid firms the broker. */
export function demoSeats(firmType: string): { label: string; position: string }[] {
  const sales = firmType === "insurance" ? "Writing agent (producer)" : firmType === "recruiter" ? "Business development (sales rep)" : "Sales rep (licensed)";
  const out = [{ label: firmType === "insurance" ? "Agent" : "Sales", position: sales }];
  if (firmType === "advisor" || firmType === "hybrid") out.push({ label: "Broker", position: "Broker (registered rep / producer)" });
  return out;
}
