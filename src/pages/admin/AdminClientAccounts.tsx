// Client Accounts (Dec 26 2026, Niko): "Client overview" (every firm account, live ones glowing, demos on a switch;
// Overview opens one account's numbers, ad spend and full live history) and "Workspaces" (the workspace manager:
// set-up, app links, archive). Firm Workspaces was folded in here; /admin/firm-workspaces redirects.
import { useSearchParams } from "react-router-dom";
import AdminFirmVault from "./AdminFirmVault";
import AdminClients from "./AdminClients";

export default function AdminClientAccounts() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get("tab") === "workspaces" ? "workspaces" : "overview";
  const pick = (t: string) => { const n = new URLSearchParams(sp); if (t === "overview") n.delete("tab"); else n.set("tab", t); setSp(n, { replace: true }); };
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-white">Client Accounts</h1>
        <div className="mt-3 inline-flex rounded-xl border border-white/10 p-1">
          {[["overview", "Client overview"], ["workspaces", "Workspaces"]].map(([k, l]) => (
            <button key={k} onClick={() => pick(k)} className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${tab === k ? "bg-white/10 text-white" : "text-white/50 hover:text-white"}`}>{l}</button>
          ))}
        </div>
      </div>
      {tab === "overview" ? <AdminFirmVault embedded /> : <AdminClients />}
    </div>
  );
}
