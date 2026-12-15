import { useCallback, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export const db = supabase as any;
export const inputCls = "bg-white/[0.06] border-white/10 text-white placeholder:text-white/30";
export const card = "rounded-2xl border border-white/10 bg-[hsla(218,42%,10%,.72)] backdrop-blur-xl shadow-[0_8px_30px_-12px_rgba(0,0,0,.6)]";

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {sub && <p className="text-sm text-white/50 mt-1">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">{label}</p>
      <p className="mt-1.5 text-2xl font-bold text-white">{value}</p>
      {hint && <p className="text-[11px] text-white/40 mt-1">{hint}</p>}
    </div>
  );
}

export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className={`${card} p-8 text-center`}>
      <p className="text-sm font-semibold text-white">{title}</p>
      <p className="text-sm text-white/50 mt-1">{body}</p>
      {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
    </div>
  );
}

export const money = (n?: number | null) =>
  n == null ? "—" : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;

export interface Household {
  id: string; client_id: string; name: string; kind: string; status: string; stage: string | null; primary_email: string | null;
  primary_phone: string | null; city: string | null; state: string | null; source: string | null; value_amount: number | null;
  last_contact_at: string | null; last_review_at: string | null; review_every_months: number | null; tags: string[]; notes: string | null;
  created_at: string; external_source: string | null;
}
export interface Member { id: string; household_id: string; full_name: string; relationship: string | null; birth_date: string | null; email: string | null; phone: string | null }
export interface Holding { id: string; household_id: string; kind: string; label: string; provider: string | null; number_last4: string | null; value_amount: number | null; premium_amount: number | null; status: string; renewal_at: string | null; notes: string | null }

/** Loads one firm's clients, members and holdings. `missing` = the tables aren't in the database yet. */
export function useFirmData(clientId: string) {
  const [state, setState] = useState<{ loading: boolean; missing: boolean; households: Household[]; members: Member[]; holdings: Holding[] }>(
    { loading: true, missing: false, households: [], members: [], holdings: [] });
  const load = useCallback(async () => {
    const [h, m, p] = await Promise.all([
      db.from("firm_households").select("*").eq("client_id", clientId).order("name"),
      db.from("firm_household_members").select("*").eq("client_id", clientId),
      db.from("firm_holdings").select("*").eq("client_id", clientId),
    ]);
    const missing = [h, m, p].some((r: any) => r.error && /does not exist|schema cache/i.test(r.error.message || ""));
    setState({ loading: false, missing, households: h.data || [], members: m.data || [], holdings: p.data || [] });
  }, [clientId]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export function NotReady() {
  return <Empty title="Almost ready" body="This workspace's database tables are being set up. Check back shortly." />;
}
