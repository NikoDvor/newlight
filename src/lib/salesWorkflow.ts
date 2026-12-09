/** Deal workflow + proposal status labels (moved out of the retired ActiveSalesContext, Dec 2026). */
export const PROPOSAL_STATUSES = [
  { key: "draft", label: "Draft", color: "bg-muted/30 text-muted-foreground" },
  { key: "ready_review", label: "Ready for Review", color: "bg-blue-500/20 text-blue-400" },
  { key: "ready_final", label: "Ready for Final Meeting", color: "bg-cyan-500/20 text-cyan-400" },
  { key: "revealed", label: "Revealed to Client", color: "bg-emerald-500/20 text-emerald-400" },
  { key: "accepted", label: "Accepted", color: "bg-emerald-500/30 text-emerald-300" },
  { key: "needs_revision", label: "Needs Revision", color: "bg-amber-500/20 text-amber-400" },
] as const;

export type ProposalStatusKey = (typeof PROPOSAL_STATUSES)[number]["key"];

// ═══════════════════════════════════════════════
// Workflow Steps
// ═══════════════════════════════════════════════
export const WORKFLOW_STEPS = [
  { key: "booked", label: "Booked" },
  { key: "workspace_created", label: "Workspace" },
  { key: "invite_sent", label: "Invite Sent" },
  { key: "first_meeting", label: "First Meeting" },
  { key: "proposal_intake", label: "Intake" },
  { key: "proposal_drafted", label: "Drafted" },
  { key: "final_meeting", label: "Final Meeting" },
  { key: "proposal_revealed", label: "Revealed" },
  { key: "activation_complete", label: "Activated" },
  { key: "payment_ready", label: "Payment Ready" },
  { key: "paid", label: "Paid" },
] as const;

export type WorkflowStepKey = (typeof WORKFLOW_STEPS)[number]["key"];
