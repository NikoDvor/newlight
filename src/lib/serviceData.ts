// Loading and saving service work (Dec 17 2026). Rules live in src/lib/serviceOps.ts; tables in the
// service_ops migration. Used by the Outreach modules (doing the work) and the AI Growth Advisor (tracking it).
import { supabase } from "@/integrations/supabase/client";
import { loadClientTiers } from "@/lib/clientTiers";
import { NEWLIGHT_DEMO_CLIENT_IDS } from "@/lib/newlightInternal";
import { modulesForSteps, nextRecurring, starterItems, todayISO, type ModuleSlug, type WorkItem, type MetricRow } from "@/lib/serviceOps";

const db = supabase as any;

export interface SvcClient {
  id: string; name: string; steps: number[]; services: ModuleSlug[]; firm: boolean; package: string | null;
  initialFee: number | null; recurringFee: number | null; signedAt: string | null; guaranteeStart: string | null; activatedAt: string | null;
  kpi: string | null; dealId: string | null;
}
export interface SvcService { id: string; client_id: string; module: ModuleSlug; started_on: string; paused: boolean; access_needed: string | null; notes: string | null }
export interface SvcPlan { client_id: string; goal: string | null; goal_metric: string | null; goal_target: number | null; next_checkin: string | null; notes: string | null }

/** Live clients NewLight serves on Steps 1–2 (paid, signed and activated), with what their deal says. */
export async function loadSvcClients(opts: { includeCommandCenterOnly?: boolean } = {}): Promise<SvcClient[]> {
  const { live } = await loadClientTiers();
  const real = live.filter((c) => !NEWLIGHT_DEMO_CLIENT_IDS.includes(c.id) && c.stage === "live");
  const ids = real.map((c) => c.id);
  if (!ids.length) return [];
  const { data: deals } = await db.from("crm_deals")
    .select("id, provisioned_client_id, package, initial_fee, recurring_fee, paid_signed_at, guarantee_started_at, fully_activated_at, retainer_kpi, created_at")
    .in("provisioned_client_id", ids).order("created_at", { ascending: false });
  return real.map((c) => {
    const d = (deals || []).find((x: any) => x.provisioned_client_id === c.id) || null;
    const steps = (c.active_steps || []).map(Number);
    return {
      id: c.id, name: c.business_name, steps, services: modulesForSteps(steps), firm: !!c.firm, package: d?.package || null,
      initialFee: d?.initial_fee != null ? Number(d.initial_fee) : null, recurringFee: d?.recurring_fee != null ? Number(d.recurring_fee) : null,
      signedAt: d?.paid_signed_at || null, guaranteeStart: d?.guarantee_started_at || d?.fully_activated_at || null, // Dec 18 2026: clock starts at the Activation Meeting (4)
      activatedAt: d?.fully_activated_at || null, kpi: d?.retainer_kpi || null, dealId: d?.id || null,
    };
  // Dec 18 2026: Command Center-only clients (Step 3) have no services; the AI Growth Advisor still lists them,
  // tagged, so their check-ins, billing and file stay in view.
  }).filter((c) => opts.includeCommandCenterOnly || c.services.length > 0);
}

export async function loadServices(clientIds?: string[]): Promise<SvcService[]> {
  let q = db.from("svc_client_services").select("id, client_id, module, started_on, paused, access_needed, notes");
  if (clientIds) q = q.in("client_id", clientIds.length ? clientIds : ["00000000-0000-0000-0000-000000000000"]);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function loadWork(o: { clientIds?: string[]; module?: string; includeDoneSince?: string } = {}): Promise<WorkItem[]> {
  let q = db.from("svc_work_items").select("*").order("due_on", { ascending: true, nullsFirst: false }).order("position").limit(3000);
  if (o.clientIds) q = q.in("client_id", o.clientIds.length ? o.clientIds : ["00000000-0000-0000-0000-000000000000"]);
  if (o.module) q = q.eq("module", o.module);
  q = o.includeDoneSince ? q.or(`status.neq.done,done_at.gte.${o.includeDoneSince}`) : q;
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function loadMetrics(o: { clientIds?: string[]; module?: string; since: string }): Promise<MetricRow[]> {
  let q = db.from("svc_metrics").select("client_id, module, metric, period, value").gte("period", o.since).limit(5000);
  if (o.clientIds) q = q.in("client_id", o.clientIds.length ? o.clientIds : ["00000000-0000-0000-0000-000000000000"]);
  if (o.module) q = q.eq("module", o.module);
  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map((r: any) => ({ ...r, value: Number(r.value) }));
}

export async function loadPlans(clientIds: string[]): Promise<SvcPlan[]> {
  if (!clientIds.length) return [];
  const { data } = await db.from("svc_client_plan").select("*").in("client_id", clientIds);
  return data || [];
}

/** Starts a service for a client: the service row plus its starter work, due from today. */
export async function startService(clientId: string, module: ModuleSlug, userId?: string | null) {
  const started = todayISO();
  const { error } = await db.from("svc_client_services").insert({ client_id: clientId, module, started_on: started, created_by: userId || null });
  if (error && !/duplicate key/i.test(error.message)) throw error;
  const { count } = await db.from("svc_work_items").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("module", module);
  if (count) return 0;
  const rows = starterItems(clientId, module, started).map((r) => ({ ...r, created_by: userId || null }));
  const { error: e2 } = await db.from("svc_work_items").insert(rows);
  if (e2) throw e2;
  return rows.length;
}

export async function setPaused(serviceId: string, paused: boolean) {
  const { error } = await db.from("svc_client_services").update({ paused, updated_at: new Date().toISOString() }).eq("id", serviceId);
  if (error) throw error;
}

export async function saveItem(id: string | null, patch: Partial<WorkItem> & { client_id?: string; module?: string }, userId?: string | null) {
  const now = new Date().toISOString();
  const { data, error } = id
    ? await db.from("svc_work_items").update({ ...patch, updated_at: now }).eq("id", id).select("*").single()
    : await db.from("svc_work_items").insert({ ...patch, created_by: userId || null }).select("*").single();
  if (error) throw error;
  return data as WorkItem;
}

export async function sendForApproval(item: WorkItem) {
  const saved = await saveItem(item.id, { status: "waiting_client", approval_status: "pending", sent_for_approval_at: new Date().toISOString(), approval_note: null, needs_approval: true, client_visible: true } as any);
  // The firm sees it under Outreach → that service, waiting for their approval.
  await db.from("notifications").insert({ client_id: item.client_id, recipient_user_id: null, type: "approval", title: `Waiting for your approval: ${item.title}`,
    message: "Your marketing team sent this for your review. Approve it or ask for changes.", linked_type: "svc_work_item", linked_id: item.id, is_read: false }).then(() => null, () => null);
  return saved;
}

/** Marks work done; monthly work gets its next copy. Returns the next copy if one was made. */
export async function finishItem(item: WorkItem, userId?: string | null): Promise<WorkItem | null> {
  await saveItem(item.id, { status: "done", done_at: new Date().toISOString(), done_by: userId || null } as any);
  const next = nextRecurring(item);
  if (!next) return null;
  return saveItem(null, next as any, userId);
}

export async function reopenItem(item: WorkItem) {
  return saveItem(item.id, { status: "doing", done_at: null } as any);
}

export async function deleteItem(id: string) {
  const { error } = await db.from("svc_work_items").delete().eq("id", id);
  if (error) throw error;
}

/** Saves one monthly number (blank clears it). */
export async function saveMetric(clientId: string, module: string, metric: string, period: string, value: number | null, userId?: string | null) {
  if (value == null || Number.isNaN(value)) {
    const { error } = await db.from("svc_metrics").delete().match({ client_id: clientId, module, metric, period });
    if (error) throw error;
    return;
  }
  const { error } = await db.from("svc_metrics").upsert({ client_id: clientId, module, metric, period, value, entered_by: userId || null, updated_at: new Date().toISOString() }, { onConflict: "client_id,module,metric,period" });
  if (error) throw error;
}

export async function savePlan(plan: SvcPlan, userId?: string | null) {
  const { error } = await db.from("svc_client_plan").upsert({ ...plan, updated_by: userId || null, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
  if (error) throw error;
}

/** Firm side: approve or ask for changes. */
export async function clientDecide(itemId: string, decision: "approved" | "changes", note?: string) {
  const { error } = await db.rpc("svc_client_decide", { p_item: itemId, p_decision: decision, p_note: note || null });
  if (error) throw error;
}
