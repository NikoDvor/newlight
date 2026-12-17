// Prospect demo accounts (Dec 17 2026). Form 1 builds each booked prospect an Enterprise demo firm account filled with
// sample clients. Salesmen open their own prospects' demos from Showcase (view-only) to show on the call; admins see
// every one under Firm Workspaces → Prospect demos, and Form 4 turns a paid prospect's demo into their real account.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, MonitorPlay, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { FIRM_TYPES } from "@/lib/subAccountPlan";

const db = supabase as any;
const typeLabel = (t: string | null) => FIRM_TYPES.find((x) => x.k === t)?.l || "Firm";

interface Demo { id: string; business_name: string; firm_type: string | null; created_at: string; owner_name: string | null; leadId: string | null; rep: string | null; paid: boolean }

export function openFirm(navigate: (to: string) => void, id: string) {
  try { sessionStorage.setItem("nl-firm-last", id); } catch { /* storage off */ }
  navigate("/firm");
}

async function loadDemos(): Promise<Demo[]> {
  const { data: cs, error } = await db.from("clients").select("id, business_name, firm_type, created_at, owner_name")
    .eq("is_demo", true).eq("onboarding_stage", "prospect_demo").neq("status", "archived").order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  const ids = (cs || []).map((c: any) => c.id);
  if (!ids.length) return [];
  const [{ data: leads }, { data: deals }] = await Promise.all([
    db.from("nl_bdr_leads").select("id, provisioned_client_id, user_id").in("provisioned_client_id", ids),
    db.from("crm_deals").select("provisioned_client_id, paid_signed_at, pay_sign_status").in("provisioned_client_id", ids),
  ]);
  const reps = [...new Set((leads || []).map((l: any) => l.user_id).filter(Boolean))];
  const { data: profs } = reps.length ? await db.from("employee_profiles").select("user_id, full_name").in("user_id", reps) : { data: [] };
  const name = new Map((profs || []).map((p: any) => [p.user_id, p.full_name]));
  return (cs || []).map((c: any) => {
    const lead = (leads || []).find((l: any) => l.provisioned_client_id === c.id);
    const paid = (deals || []).some((d: any) => d.provisioned_client_id === c.id && (d.paid_signed_at || d.pay_sign_status === "paid_signed"));
    return { ...c, leadId: lead?.id || null, rep: lead ? (name.get(lead.user_id) as string) || null : null, paid };
  });
}

/** mode "rep": a salesman's own prospects (the database shows him only those). mode "admin": all, with Form 4 for paid ones. */
export default function ProspectDemos({ mode }: { mode: "rep" | "admin" }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Demo[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { loadDemos().then(setRows).catch((e) => setErr(e?.message || "Couldn't load demos")); }, []);

  const title = mode === "rep" ? "My prospects' demo accounts" : "Prospect demos (not activated)";
  const sub = mode === "rep"
    ? "Built when you book Form 1: their own firm account with sample clients. Open it on the call to show them their system. View-only."
    : "Built at Form 1 for every booked prospect. When they pay, run Form 4 on it: the sample data is cleared and it becomes their account.";

  return (
    <section className="rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,6%,.62)] p-4 [text-shadow:none]">
      <p className="flex items-center gap-2 text-sm font-bold text-white"><MonitorPlay className="h-4 w-4 text-[hsl(197,92%,68%)]" />{title}{rows && <span className="text-xs font-normal text-white/40">· {rows.length}</span>}</p>
      <p className="mt-1 text-xs text-white/50">{sub}</p>
      {err && <p className="mt-3 text-xs text-red-300">{err}</p>}
      {!rows && !err && <p className="mt-3 text-xs text-white/40">Loading…</p>}
      {rows && !rows.length && <p className="mt-3 text-xs text-white/45">{mode === "rep" ? "None yet. Book a prospect with Form 1 and their demo shows up here." : "None yet."}</p>}
      {rows && rows.length > 0 && (
        <div className="mt-3 divide-y divide-white/[0.06]">
          {rows.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="min-w-[180px] flex-1">
                <p className="truncate text-sm font-semibold text-white">{d.business_name}</p>
                <p className="truncate text-[11px] text-white/45">{typeLabel(d.firm_type)} · Enterprise{mode === "admin" && d.rep ? ` · ${d.rep}` : ""} · built {new Date(d.created_at).toLocaleDateString()}</p>
              </div>
              {d.paid && mode === "admin" && <span className="rounded border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">Paid</span>}
              <button onClick={() => openFirm(navigate, d.id)} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/5">Open demo<ArrowUpRight className="h-3 w-3" /></button>
              {mode === "admin" && (
                <button onClick={() => (d.paid ? navigate(`/admin/firm-activation/${d.id}`) : toast.info("Form 4 opens once they've paid and signed."))}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${d.paid ? "bg-emerald-600 text-white hover:bg-emerald-700" : "border border-white/10 text-white/40"}`}><Sparkles className="h-3 w-3" />Form 4</button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
