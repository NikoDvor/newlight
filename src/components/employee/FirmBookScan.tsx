// Dec 26 2026 (Niko · Wave 1): Book Scan — one button turns the firm's own client list into today's calls,
// one reason per row (age milestones, money about to move, renewals, coverage gaps, quiet clients).
// Rules in src/lib/firmNiche.ts bookScan (tested). "Turns 65" is always mail, never a call (CMS: no
// unsolicited Medicare contact). Adding a row creates a Dialer lead marked as an existing client.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { bookScan, type ScanItem } from "@/lib/firmNiche";
import { Phone, Mail, Plus, Check } from "lucide-react";
import { toast } from "sonner";

const db = supabase as any;

export function FirmBookScan({ existingLeadNames }: { existingLeadNames: Set<string> }) {
  const scope = getAccountScope();
  const [items, setItems] = useState<ScanItem[] | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [group, setGroup] = useState<string | null>(null);

  useEffect(() => {
    if (!scope?.clientId) return;
    (async () => {
      const [hh, mm, ho] = await Promise.all([
        db.from("firm_households").select("id, name, status, primary_phone, state, tags, last_contact_at").eq("client_id", scope.clientId).eq("status", "client").limit(5000),
        db.from("firm_household_members").select("household_id, full_name, birth_date, relationship").eq("client_id", scope.clientId).limit(20000),
        db.from("firm_holdings").select("household_id, label, kind, status, renewal_at, provider").eq("client_id", scope.clientId).limit(20000),
      ]);
      setItems(bookScan(hh.data || [], mm.data || [], ho.data || [], scope.firmType));
    })().catch(() => setItems([]));
  }, [scope?.clientId, scope?.firmType]);

  const groups = useMemo(() => { const g = new Map<string, number>(); for (const i of items || []) g.set(i.group, (g.get(i.group) || 0) + 1); return [...g.entries()]; }, [items]);
  const shown = (items || []).filter((i) => !group || i.group === group);
  const callable = shown.filter((i) => i.action === "call" && i.phone && !added.has(i.key) && !existingLeadNames.has(i.name.toLowerCase()));

  const addLeads = async (rows: ScanItem[]) => {
    if (!scope?.clientId || !rows.length) return;
    setBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again");
      const { error } = await db.from("firm_nl_bdr_leads").insert(rows.map((r) => ({
        client_id: scope.clientId, user_id: user.id, business_name: r.name, owner_name: r.name, phone: r.phone,
        list_name: "Scan client book", lead_source: "Existing client", source_type: "book_scan", contact_basis: "firm_customer",
        pipeline_stage: "warm", why_now: r.reason, intake: { kind: "person", book_reason: r.reason, household_id: r.household_id },
      })));
      if (error) throw error;
      setAdded((s) => new Set([...s, ...rows.map((r) => r.key)]));
      toast.success(`${rows.length} added to your Dialer`);
    } catch (e) { toast.error((e as Error).message || "Couldn't add them"); }
    setBusy(false);
  };

  if (items === null) return <p className="py-3 text-center text-xs text-white/45">Scanning your client book…</p>;
  if (!items.length) return <p className="py-3 text-center text-xs text-white/45">Nothing in your client book needs a call right now. Add birth dates, policies and renewal dates on client profiles and Scan client book will find the reasons.</p>;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        <button type="button" onClick={() => setGroup(null)} className={`rounded-full border px-2 py-0.5 ${!group ? "border-white/40 text-white" : "border-white/10 text-white/55"}`}>All · {items.length}</button>
        {groups.map(([g, n]) => <button key={g} type="button" onClick={() => setGroup(g)} className={`rounded-full border px-2 py-0.5 ${group === g ? "border-white/40 text-white" : "border-white/10 text-white/55"}`}>{g} · {n}</button>)}
        {callable.length > 0 && <button type="button" disabled={busy} onClick={() => addLeads(callable)} className="ml-auto rounded-md bg-[hsl(142,72%,40%)] px-2.5 py-1 font-semibold text-white disabled:opacity-50"><Plus className="mr-1 inline h-3.5 w-3.5" />Add {callable.length} to today's calls</button>}
      </div>
      <ul className="divide-y divide-white/[0.06]">
        {shown.slice(0, 100).map((i) => (
          <li key={i.key} className="flex items-center gap-2 py-1.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-white">{i.name}</p>
              <p className="truncate text-[11px] text-white/55">{i.reason}</p>
            </div>
            {i.action === "mail" ? (
              <span className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-[hsl(38,95%,62%)]" title="Medicare rules: no unsolicited calls. Send a letter or email with a reply card."><Mail className="mr-1 inline h-3 w-3" />Mail, don't call</span>
            ) : added.has(i.key) || existingLeadNames.has(i.name.toLowerCase()) ? (
              <span className="text-[11px] text-[hsl(142,72%,60%)]"><Check className="mr-0.5 inline h-3.5 w-3.5" />In Dialer</span>
            ) : i.phone ? (
              <button type="button" disabled={busy} onClick={() => addLeads([i])} className="rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80"><Phone className="mr-1 inline h-3 w-3" />Add</button>
            ) : <span className="text-[10.5px] text-white/35">No phone on file</span>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[10.5px] text-white/40">From your own client book only. Medicare-age reminders are mail-only, and nothing here is shared outside your firm.</p>
    </div>
  );
}
