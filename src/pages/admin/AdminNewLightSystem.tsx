import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CalendarDays, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { InternalWorkspace } from "@/components/admin/InternalWorkspace";
import PipelineRevenueOpportunity from "@/components/pipeline/PipelineRevenueOpportunity";
import { NEWLIGHT_INTERNAL_CLIENT_ID, NEWLIGHT_SCOPE_FILTER } from "@/lib/newlightInternal";

/**
 * NewLight's own system in admin (Dec 2026). These screens used to be reached only by switching into
 * the "NewLight Internal" sub-account. Each is an admin page reading NewLight's rows (admin-owned +
 * legacy internal); the client-app pages and the sub-accounts are not changed.
 */
const SalesFormsBuilder = lazy(() => import("./newlight/SalesFormsBuilder"));
const OnboardingCalendarDetail = lazy(() => import("./newlight/OnboardingCalendarDetail"));
const AgencyBusinessHealth = lazy(() => import("./newlight/AgencyBusinessHealth"));
const AgencyRevenueOpportunities = lazy(() => import("./newlight/AgencyRevenueOpportunities"));
const AgencyPriorityActions = lazy(() => import("./newlight/AgencyPriorityActions"));
const AgencyLiveActivity = lazy(() => import("./newlight/AgencyLiveActivity"));
const NewLightNotifications = lazy(() => import("./newlight/NewLightNotifications"));
const NewLightBranding = lazy(() => import("./newlight/NewLightBranding"));

const loading = <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>;
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";
const pill = (on: boolean) => `px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${on ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`;
const spinner = <div className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-white/50" /></div>;

function Wrapped({ children }: { children: React.ReactNode }) {
  return <InternalWorkspace><Suspense fallback={loading}>{children}</Suspense></InternalWorkspace>;
}

/** Sales Tools → Sales Forms: the questions on Form 1 (booking), Form 2 and Form 3. */
export function AdminSalesForms() {
  return (
    <div className="space-y-4">
      <NewLightHero title="Sales Forms" subtitle="The questions on Form 1 (booking), Form 2 and Form 3" />
      <Wrapped><SalesFormsBuilder /></Wrapped>
    </div>
  );
}

/** Lead Supply → Contacts & Inbound: NewLight's companies, contacts and website leads (read-only). */
export function AdminInbound() {
  const [tab, setTab] = useState<"contacts" | "companies">("contacts");
  const [q, setQ] = useState("");
  const [contacts, setContacts] = useState<any[] | null>(null);
  const [companies, setCompanies] = useState<any[] | null>(null);
  useEffect(() => {
    const db = supabase as any;
    db.from("crm_contacts").select("id, full_name, email, phone, lead_source, city, state, created_at")
      .or(NEWLIGHT_SCOPE_FILTER).order("created_at", { ascending: false }).limit(1000)
      .then(({ data }: any) => setContacts(data || []));
    db.from("crm_companies").select("id, company_name, phone, email, city, state, created_at")
      .or(NEWLIGHT_SCOPE_FILTER).order("created_at", { ascending: false }).limit(2000)
      .then(({ data }: any) => setCompanies(data || []));
  }, []);
  const s = q.trim().toLowerCase();
  const match = (...v: any[]) => !s || v.some((x) => String(x || "").toLowerCase().includes(s));
  const list = tab === "contacts" ? contacts : companies;
  const rows = (list || []).filter((r: any) => tab === "contacts"
    ? match(r.full_name, r.email, r.phone, r.lead_source, r.city, r.state)
    : match(r.company_name, r.email, r.phone, r.city, r.state));
  const loc = (r: any) => [r.city, r.state].filter(Boolean).join(", ") || "—";
  return (
    <div className="space-y-4">
      <NewLightHero title="Contacts & Inbound" subtitle="NewLight's companies, contacts and website leads" />
      <p className="text-xs text-white/55">Read-only. Website, ads and social leads arrive here as contacts with their source. Work leads in Lead Organization.</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl p-1 bg-white/[0.04] border border-white/10">
          <button type="button" className={pill(tab === "contacts")} onClick={() => setTab("contacts")}>Contacts{contacts ? ` (${contacts.length})` : ""}</button>
          <button type="button" className={pill(tab === "companies")} onClick={() => setTab("companies")}>Companies{companies ? ` (${companies.length})` : ""}</button>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, phone, city…"
          className="ml-auto h-9 w-full sm:w-72 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-sm text-white placeholder:text-white/35" />
      </div>
      <div className={`${card} overflow-x-auto`}>
        {list === null ? spinner : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-white/50">{s ? "Nothing matches that search." : tab === "contacts" ? "No contacts yet. Website leads show up here once the site tracker is installed." : "No companies yet."}</p>
        ) : (
          <table className="w-full text-left text-[13px] text-white/85">
            <thead className="text-[11px] uppercase tracking-wide text-white/45">
              {tab === "contacts"
                ? <tr><th className="py-2 pr-3">Name</th><th className="pr-3">Email</th><th className="pr-3">Phone</th><th className="pr-3">Source</th><th className="pr-3">Location</th><th>Added</th></tr>
                : <tr><th className="py-2 pr-3">Company</th><th className="pr-3">Phone</th><th className="pr-3">Email</th><th className="pr-3">Location</th><th>Added</th></tr>}
            </thead>
            <tbody>
              {rows.slice(0, 300).map((r: any) => (
                <tr key={r.id} className="border-t border-white/5">
                  {tab === "contacts" ? (<>
                    <td className="py-2 pr-3 font-medium text-white">{r.full_name || "—"}</td><td className="pr-3">{r.email || "—"}</td><td className="pr-3">{r.phone || "—"}</td>
                    <td className="pr-3">{r.lead_source || "—"}</td><td className="pr-3">{loc(r)}</td>
                  </>) : (<>
                    <td className="py-2 pr-3 font-medium text-white">{r.company_name || "—"}</td><td className="pr-3">{r.phone || "—"}</td><td className="pr-3">{r.email || "—"}</td><td className="pr-3">{loc(r)}</td>
                  </>)}
                  <td>{new Date(r.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rows.length > 300 && <p className="pt-3 text-xs text-white/45">Showing 300 of {rows.length}. Search to narrow it down.</p>}
      </div>
    </div>
  );
}

/** Calendars → Onboarding Calendars: NewLight's service check-in calendars and their hours. */
export function AdminOnboardingCalendars() {
  const { calendarId } = useParams();
  const [cals, setCals] = useState<any[] | null>(null);
  useEffect(() => {
    if (calendarId) return;
    (supabase as any).from("calendars").select("id, calendar_name, calendar_type, timezone, is_active")
      .or(NEWLIGHT_SCOPE_FILTER).order("calendar_name")
      .then(({ data }: any) => setCals(data || []));
  }, [calendarId]);
  if (calendarId) {
    return (
      <div className="space-y-4">
        <NewLightHero title="Onboarding Calendar" subtitle="Hours, meeting types and booking rules" />
        <Wrapped><OnboardingCalendarDetail /></Wrapped>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <NewLightHero title="Onboarding Calendars" subtitle="Service check-in calendars used by Pay & Sign" />
      <p className="text-xs text-white/55">Each service point of contact gets a calendar the first time a client books an onboarding or check-in meeting. Open one to set its hours.</p>
      <div className={card}>
        {cals === null ? spinner : cals.length === 0 ? (
          <p className="py-8 text-center text-sm text-white/50">No onboarding calendars yet. One is created automatically when a service contact is first booked (Pay & Sign or a client's Recurring Meetings tab).</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {cals.map((c) => (
              <li key={c.id}>
                <Link to={`/admin/onboarding-calendars/${c.id}`} className="flex items-center gap-3 py-3 text-sm text-white/85 hover:text-white">
                  <CalendarDays className="h-4 w-4 text-white/50" />
                  <span className="font-medium">{c.calendar_name || "Calendar"}</span>
                  <span className="text-xs text-white/45">{[c.calendar_type, c.timezone].filter(Boolean).join(" · ")}</span>
                  {c.is_active === false && <span className="ml-auto text-xs text-white/40">Inactive</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Dashboard → Agency View: NewLight's business health, revenue opportunities, priority actions and live feed. */
const AGENCY_VIEWS = [
  { key: "health", label: "Business Health" },
  { key: "revenue", label: "Revenue Opportunities" },
  { key: "actions", label: "Priority Actions" },
  { key: "activity", label: "Live Feed" },
];
export function AdminAgencyView() {
  const [params, setParams] = useSearchParams();
  const view = AGENCY_VIEWS.some((v) => v.key === params.get("view")) ? params.get("view")! : "health";
  return (
    <div className="space-y-4">
      <NewLightHero title="Agency View" subtitle="NewLight's business health, revenue opportunities, priority actions and live feed" />
      <div className="inline-flex flex-wrap rounded-xl p-1 bg-white/[0.04] border border-white/10">
        {AGENCY_VIEWS.map((v) => (
          <button key={v.key} type="button" className={pill(view === v.key)} onClick={() => setParams({ view: v.key })}>{v.label}</button>
        ))}
      </div>
      <Wrapped>
        {view === "health" && <AgencyBusinessHealth />}
        {view === "revenue" && <AgencyRevenueOpportunities />}
        {view === "actions" && <AgencyPriorityActions />}
        {view === "activity" && <AgencyLiveActivity />}
      </Wrapped>
    </div>
  );
}

/** Dashboard → Lost Deals: why deals are lost. */
export function AdminLostDeals() {
  return (
    <div className="space-y-4">
      <NewLightHero title="Lost Deals" subtitle="Why we're losing deals, by reason" />
      <PipelineRevenueOpportunity clientId={NEWLIGHT_INTERNAL_CLIENT_ID} variant="admin" source="bdr" sections={["lost"]} />
    </div>
  );
}

/** System → Branding: NewLight's logo, colors and app name. */
export function AdminBranding() {
  return (
    <div className="space-y-4">
      <NewLightHero title="Branding" subtitle="NewLight's logo, colors and app name" />
      <Wrapped><NewLightBranding /></Wrapped>
    </div>
  );
}

/** System → Notifications: NewLight's alerts. */
export function AdminNotifications() {
  return (
    <div className="space-y-4">
      <NewLightHero title="Notifications" subtitle="NewLight's alerts" />
      <Wrapped><NewLightNotifications /></Wrapped>
    </div>
  );
}
