import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useFirm } from "@/pages/firm/FirmLayout";
import { PageHeader, card } from "@/pages/firm/firmUi";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import { PWAInstallButton } from "@/components/PWAInstallButton";
import { useActingUser } from "./repContext";
import { useRepWork } from "./repData";

/** Salesman "My Profile" (Dec 15 2026): seat, targets, account. */
export default function RepProfile() {
  const { firm } = useFirm();
  const acting = useActingUser();
  const { user, signOut } = useWorkspace();
  const navigate = useNavigate();
  const w = useRepWork(firm.id, acting.id);
  const row = (l: string, v: React.ReactNode) => <div className="flex justify-between gap-4 border-t border-white/[0.06] py-2 text-sm first:border-0"><span className="text-white/50">{l}</span><span className="text-right text-white/85">{v}</span></div>;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="My Profile" sub="Your seat at the firm and your account." />
      <div className={`${card} p-5`}>
        {row("Name", acting.rep?.name || "—")}
        {row("Role", acting.rep?.seat.role || "Sales rep")}
        {row("Firm", firm.business_name)}
        {row("Firm type", FIRM_TYPES.find((t) => t.k === firm.firm_type)?.l || "—")}
        {row("Sign-in email", acting.rep?.preview ? "(preview)" : user?.email || "—")}
        {row("Dials / day target", w.rules?.daily_dials ?? "Not set")}
        {row("Meetings / week target", w.rules?.weekly_meetings ?? "Not set")}
        {row("Leads per claim", w.rules?.pull_size ?? 50)}
      </div>
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-5`}>
        <div><p className="text-sm font-semibold text-white">Put it on your phone</p><p className="text-[12px] text-white/50">Install the app to your home screen to dial and log on the go.</p></div>
        <PWAInstallButton />
      </div>
      {!acting.rep?.preview && <button onClick={async () => { await signOut(); navigate("/auth"); }} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm text-white/80 hover:bg-white/[0.06]"><LogOut className="h-4 w-4" /> Sign out</button>}
    </div>
  );
}
