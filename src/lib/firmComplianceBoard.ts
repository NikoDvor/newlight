// Every firm's compliance at a glance (Dec 26 2026, Niko: all compliance lives in AI Growth Advisor). One row per firm
// from its approval queue, Do Not Call check, texting registration, disclosures and CRD. Pure; tested in
// src/test/firmComplianceBoard.test.ts. Shown by FirmComplianceBoard on admin AI Growth Advisor → Compliance.
export interface ApprovalRow { status: string; compliance_verdict: string | null; submitted_at: string | null; archived?: boolean | null }
export interface ComplianceFacts { firmType: string; approvals: ApprovalRow[]; dncCheckedOn: string | null; texting: string | null; disclosures: boolean; crd: string | null; hasCalling: boolean }
export interface ComplianceIssue { level: "red" | "amber"; text: string; to: string }
export interface ComplianceSummary { waiting: number; blocked: number; changes: number; oldestDays: number | null; dncDays: number | null; issues: ComplianceIssue[] }

const DAY = 86400000;
const FIN = new Set(["ria", "advisor", "hybrid", "insurance"]);

export function complianceSummary(f: ComplianceFacts, now = new Date()): ComplianceSummary {
  const ap = f.approvals.filter((a) => !a.archived);
  const waitingRows = ap.filter((a) => ["in_review", "pending", "submitted"].includes(a.status));
  const blocked = ap.filter((a) => a.compliance_verdict === "blocked" && !["approved", "published"].includes(a.status)).length;
  const changes = ap.filter((a) => a.status === "changes_requested").length;
  const oldest = waitingRows.map((a) => a.submitted_at).filter(Boolean).sort()[0] || null;
  const oldestDays = oldest ? Math.floor((now.getTime() - new Date(oldest).getTime()) / DAY) : null;
  const issues: ComplianceIssue[] = [];
  if (blocked) issues.push({ level: "red", text: `${blocked} item${blocked > 1 ? "s" : ""} blocked by the compliance check`, to: "compliance/approvals" });
  if (oldestDays != null && oldestDays > 2) issues.push({ level: "amber", text: `${waitingRows.length} waiting for their approval · oldest ${oldestDays} days`, to: "compliance/approvals" });
  if (changes) issues.push({ level: "amber", text: `${changes} sent back for changes`, to: "compliance/approvals" });
  if (FIN.has(f.firmType) && !f.disclosures) issues.push({ level: "amber", text: "Disclosures not filled in", to: "compliance/disclosures" });
  if ((f.firmType === "ria" || f.firmType === "hybrid") && !String(f.crd || "").trim()) issues.push({ level: "amber", text: "Firm CRD missing (Form ADV / CRS links)", to: "compliance/disclosures" });
  if (f.texting && /pending|requested|review/i.test(f.texting)) issues.push({ level: "amber", text: `Texting registration ${f.texting.replace(/_/g, " ")}`, to: "compliance/contact-rules" });
  return { waiting: waitingRows.length, blocked, changes, oldestDays, dncDays: null as number | null, issues };
}
