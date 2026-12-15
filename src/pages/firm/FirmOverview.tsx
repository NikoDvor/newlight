import { Link } from "react-router-dom";
import { BellRing, Users, KanbanSquare, Upload, ShieldCheck } from "lucide-react";
import { useFirm } from "./FirmLayout";
import { useFirmData, PageHeader, Stat, card, money, NotReady } from "./firmUi";
import { monitorAlerts } from "@/lib/firmWorkspace";

export default function FirmOverview() {
  const { firm, steps, words } = useFirm();
  const d = useFirmData(firm.id);
  const has3 = steps.includes(3);
  const clients = d.households.filter((h) => h.status === "client");
  const prospects = d.households.filter((h) => h.status === "prospect");
  const value = clients.reduce((s, h) => s + (h.value_amount || 0), 0);
  const alerts = monitorAlerts(d.households, d.members, d.holdings);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={`Welcome, ${firm.business_name}`} sub="Your clients, pipeline and what needs attention today." />
      {has3 && d.missing && <NotReady />}
      {has3 && !d.missing && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Stat label={words.clients} value={d.loading ? "…" : clients.length} />
            <Stat label="Prospects" value={d.loading ? "…" : prospects.length} />
            <Stat label={words.value} value={d.loading ? "…" : money(value)} hint="Across current clients" />
            <Stat label="Needs attention" value={d.loading ? "…" : alerts.length} />
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className={`${card} p-5 lg:col-span-2`}>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-2"><BellRing className="h-3.5 w-3.5" /> Needs attention</p>
                <Link to="/firm/monitoring" className="text-xs text-[hsl(197,92%,68%)] hover:underline">See all</Link>
              </div>
              {alerts.length === 0 ? <p className="text-sm text-white/45">Nothing due. Reviews, birthdays, renewals and quiet clients show up here.</p> : (
                <ul className="divide-y divide-white/5">
                  {alerts.slice(0, 6).map((a) => (
                    <li key={a.key} className="flex items-center justify-between py-2.5">
                      <div><p className="text-sm text-white">{a.title}</p><p className="text-[11px] text-white/45">{a.household}</p></div>
                      <span className={`text-[11px] font-semibold ${a.tone === "red" ? "text-red-300" : a.tone === "amber" ? "text-amber-300" : "text-sky-300"}`}>{a.due}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className={`${card} p-5 space-y-2`}>
              <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-2">Quick links</p>
              {[
                { to: "/firm/clients", l: words.clients, icon: Users },
                { to: "/firm/pipeline", l: "Pipeline", icon: KanbanSquare },
                { to: "/firm/import", l: "Bring your CRM", icon: Upload },
                { to: "/firm/compliance", l: "Compliance Center", icon: ShieldCheck },
              ].map((x) => (
                <Link key={x.to} to={x.to} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/75 hover:bg-white/[0.06] hover:text-white">
                  <x.icon className="h-4 w-4" /> {x.l}
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
      {!has3 && (
        <div className={`${card} p-6`}>
          <p className="text-sm text-white/70">Your marketing is live in <Link to="/firm/marketing" className="text-[hsl(197,92%,68%)] hover:underline">Growth channels</Link>.</p>
        </div>
      )}
    </div>
  );
}
