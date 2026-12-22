// Accounts (Dec 16 2026): every account (and, for hybrid firms, policy) across the firm's households, with totals.
// Accounts are added from a household's file; CRM import brings them in too.
import { useMemo, useState } from "react";
import { useFirm } from "./firmCtx";
import { useFirmData, PageHeader, card, money, NotReady, Empty, Stat } from "./firmUi";
import FirmPolicies from "./FirmPolicies";
import FirmPlacements from "./FirmPlacements";

export default function FirmAccounts() {
  const { firm, words } = useFirm();
  const d = useFirmData(firm.id);
  const [tab, setTab] = useState<"account" | "policy">("account");
  const [q, setQ] = useState("");
  const hybrid = firm.firm_type === "hybrid";
  const name = (id: string) => d.households.find((h) => h.id === id)?.name || "";
  const rows = useMemo(() => d.holdings.filter((h) => h.kind === "account" && (!q || `${h.label} ${h.provider || ""} ${name(h.household_id)}`.toLowerCase().includes(q.toLowerCase()))), [d.holdings, d.households, q]); // eslint-disable-line react-hooks/exhaustive-deps
  if (firm.firm_type === "insurance") return <FirmPolicies />;
  if (firm.firm_type === "recruiter") return <FirmPlacements />;
  if (d.missing) return <><PageHeader title="Accounts" /><NotReady /></>;
  const accounts = d.holdings.filter((h) => h.kind === "account");
  const total = accounts.reduce((s, a) => s + (a.value_amount || 0), 0);
  const providers = new Set(accounts.map((a) => a.provider).filter(Boolean)).size;
  return (
    <div>
      <PageHeader title={hybrid ? "Accounts & Policies" : "Accounts"} sub={`Every account across your ${words.clients.toLowerCase()}, its value and where it's held.`} />
      {hybrid && (
        <div className="mb-4 flex gap-2">
          {(["account", "policy"] as const).map((k) => <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-xs ${tab === k ? "bg-white/10 text-white" : "text-white/55"}`}>{k === "account" ? "Accounts" : "Policies"}</button>)}
        </div>
      )}
      {hybrid && tab === "policy" ? <FirmPolicies /> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label={words.value} value={money(total)} hint={`${accounts.length} accounts`} />
            <Stat label={words.clients} value={new Set(accounts.map((a) => a.household_id)).size} hint="with at least one account" />
            <Stat label="Custodians / providers" value={providers} />
          </div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search accounts" className="mb-3 w-full max-w-sm rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-white/30" />
          {rows.length === 0 ? <Empty title="No accounts yet" body={`Open a ${words.client.toLowerCase()} and add an account, or bring them in with CRM import.`} /> : (
            <div className={`${card} overflow-x-auto`}>
              <table className="nl-native-table w-full min-w-[560px] text-sm">
                <thead><tr className="text-left text-[11px] uppercase tracking-wider text-white/45"><th className="p-3">Account</th><th className="p-3">{words.client}</th><th className="p-3">Provider</th><th className="p-3 text-right">Value</th><th className="p-3">Status</th></tr></thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.id} className="border-t border-white/5 text-white/80">
                      <td className="p-3">{a.label}{a.number_last4 ? <span className="text-white/40"> ···{a.number_last4}</span> : null}</td>
                      <td className="p-3">{name(a.household_id)}</td>
                      <td className="p-3">{a.provider || "—"}</td>
                      <td className="p-3 text-right">{money(a.value_amount)}</td>
                      <td className="p-3 capitalize">{a.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
