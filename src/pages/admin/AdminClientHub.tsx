import { ExampleRows } from "@/components/ui/ExampleRows";
import { useEffect, useMemo, useState } from "react";
import { endClientCheckins } from "@/lib/offboarding";
import { HandBack } from "@/components/service/HandBack";
import { Link, NavLink, Navigate, useNavigate, useParams } from "react-router-dom";
import GrowthAdvisor from "@/components/service/GrowthAdvisor";
import { ArrowLeft, ExternalLink, FileText, KeyRound, Loader2, Mail, Phone, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { Button } from "@/components/ui/button";
import { Countdown } from "@/components/clients/Countdown";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { OPEN_EXCLUDE, dueAt, loadClientFile, loadClientList, localDay, type ClientFile, type ClientListRow } from "@/lib/clientFile";
import { loadClientHistory, type ClientHistory } from "@/lib/clientHistory";
import { ClientForms, ClientInteractions, ClientJourney, ClientMeetings } from "@/components/clients/ClientHistoryView";
import { ClientVault } from "@/components/clients/ClientVault";
import SalesmanCommissionCard from "@/components/admin/SalesmanCommissionCard";
import { useLiveRefresh, useLiveVersion } from "@/hooks/useLiveRefresh";


const usd = (n: number | null | undefined) => `$${Math.round(Number(n || 0)).toLocaleString()}`;
const day = (s: string | null | undefined) => (s ? localDay(s)!.toLocaleDateString() : "—");
/** Supabase hides an edge function's error body behind "non-2xx": read it. */
async function fnError(error: any, data: any): Promise<string | null> {
  if (!error) return data?.error || null;
  try { const b = await error.context?.json?.(); if (b?.error) return b.error; } catch { /* not JSON */ }
  return error.message || "Something went wrong";
}
const when = (s: string | null | undefined) => (s ? new Date(s).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—");
const PKG: Record<string, string> = { growth: "Growth", command_center: "Command Center", enterprise: "Enterprise" };
const card = "rounded-2xl border border-white/10 bg-white/[0.03] p-4";
const h2 = "text-xs font-semibold uppercase tracking-wider text-white/45 mb-2";

/**
 * Won Clients → Clients (Dec 2026): every paid + signed client, current and former, and one file per
 * client — business, people, deal, payments (with countdown), signed documents, meetings, who we've
 * contacted, status and app access. Replaces Client Records + Clients Overview (now the Health tab).
 * Service results (SEO, revenue we made them) are Growth Systems, not here.
 */
export default function AdminClientHub() {
  const { clientId } = useParams<{ clientId?: string }>();
  // Dec 18 2026: the old combined dashboard is retired; client health (flags, work, guarantee, payments, renewal) lives in AI Growth Advisor → Clients.
  // Dec 18 2026 (Niko): client health (flags, work, deliverables, firm access, tools, billing) lives here, not as an AI Growth Advisor tab.
  if (clientId === "health") return <Shell tab="health"><GrowthAdvisor view="clients" embedded /></Shell>;
  if (clientId) return <ClientFileView clientId={clientId} />;
  return <Shell tab="clients"><ClientList /></Shell>;
}

function Spin() { return <div className="py-10 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-white/40" /></div>; }

function Shell({ tab, children }: { tab: "clients" | "health"; children: React.ReactNode }) {
  const pill = (on: boolean) => `px-3.5 py-1.5 rounded-lg text-xs font-semibold ${on ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white"}`;
  return (
    <div className="space-y-5">
      <NewLightHero title="Clients" subtitle="Every client's file: who they are, what they bought, what they paid and owe, what they signed and who we've talked to" />
      <div className="flex gap-1">
        <NavLink to="/admin/won-clients" end className={() => pill(tab === "clients")}>Clients</NavLink>
        <NavLink to="/admin/clients" className={() => pill(false)}>Accounts</NavLink>
        <NavLink to="/admin/won-clients/health" className={() => pill(tab === "health")}>Health</NavLink>
      </div>
      {children}
    </div>
  );
}

function ClientList() {
  const [rows, setRows] = useState<ClientListRow[] | null>(null);
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"current" | "former" | "all">("current");
  useEffect(() => { loadClientList().then(setRows); }, []);
  useLiveRefresh(() => { loadClientList().then(setRows); }, ["crm_deals", "clients", "nl_billing_schedule"]);
  const shown = useMemo(() => (rows || [])
    .filter((r) => show === "all" || (show === "former" ? r.status === "former" : r.status !== "former"))
    .filter((r) => !q || `${r.business} ${r.owner || ""} ${r.salesman || ""}`.toLowerCase().includes(q.toLowerCase())), [rows, q, show]);
  if (!rows) return <Spin />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients…"
            className="h-8 w-56 pl-8 pr-2 rounded-lg bg-white/[0.05] border border-white/10 text-sm text-white placeholder:text-white/35" />
        </div>
        {(["current", "former", "all"] as const).map((k) => (
          <button key={k} onClick={() => setShow(k)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${show === k ? "bg-white/10 text-white" : "text-white/50"}`}>
            {k === "current" ? "Current" : k === "former" ? "Former" : "All"}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className={`${card} text-sm text-white/45 text-center`}>{rows.length ? "No clients match." : <ExampleRows note="No paid + signed clients yet. They appear here once they finish Pay & Sign (3), like this:" rows={[{ primary: "Summit Wealth Partners", secondary: "Dana Lee · Growth · monthly · Niko Dvortcsak", meta: "Next payment in 12d · $15,000 paid" }, { primary: "Harbor Financial", secondary: "Sam Ortiz · Command Center · annual", meta: "Renews Mar 3" }]} />}</p>
      ) : (
        <div className={`${card} p-0 overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead className="text-xs text-white/40"><tr>
              <th className="text-left font-medium p-3">Client</th><th className="text-left font-medium">Package</th>
              <th className="text-left font-medium">Salesman</th><th className="text-left font-medium">Next payment</th>
              <th className="text-right font-medium p-3">Paid to date</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-t border-white/5 hover:bg-white/[0.03]">
                  <td className="p-3"><Link to={`/admin/won-clients/${r.id}`} className="text-white font-medium hover:underline">{r.business}</Link>
                    <p className="text-xs text-white/40">{r.owner || ""}{r.status !== "current" ? ` · ${r.status}` : ""}</p></td>
                  <td className="text-white/70">{PKG[r.pkg || ""] || r.pkg || "—"}<span className="text-white/35"> · {r.cadence || "monthly"}</span></td>
                  <td className="text-white/70">{r.salesman || "—"}</td>
                  <td>{r.nextDue ? <><Countdown to={dueAt(r.nextDue.date)} /><p className="text-xs text-white/40">{usd(r.nextDue.amount)} · {day(r.nextDue.date)}</p></> : <span className="text-white/35">—</span>}</td>
                  <td className="p-3 text-right text-white">{usd(r.lifetime)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Field({ k, v }: { k: string; v: React.ReactNode }) {
  return <div><p className="text-[11px] text-white/45">{k}</p><p className="text-sm text-white/90 break-words">{v ?? "—"}</p></div>;
}

function ClientFileView({ clientId }: { clientId: string }) {
  const navigate = useNavigate();
  const { setViewMode, setActiveClientId } = useWorkspace();
  const [f, setF] = useState<ClientFile | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  // Complete profile (Dec 10 2026): every form, meeting and interaction, loaded after the file itself.
  const [hist, setHist] = useState<ClientHistory | null>(null);
  const reload = () => loadClientFile(clientId).then((x) => {
    setF(x); setNotes(x.client?.notes || "");
    loadClientHistory(x, clientId).then(setHist).catch(() => setHist(null));
  });
  useEffect(() => { reload(); }, [clientId]); // eslint-disable-line
  useLiveRefresh(reload, ["crm_deals", "clients", "nl_billing_schedule", "bdr_calendar_events", "bdr_meeting_outcomes", "notifications"]);

  if (!f) return <Spin />;
  if (!f.client) return <p className="text-sm text-white/50 p-6">Client not found.</p>;
  const { client: c, deal: d, lead, firm } = f;
  const now = Date.now();
  const open = f.schedule.filter((s) => !s.paid_at && !OPEN_EXCLUDE.includes(s.status));
  const next = open[0];
  const paid = f.schedule.filter((s) => s.paid_at || s.status === "paid");
  const lifetime = paid.reduce((t, s) => t + Number(s.amount || 0), 0);
  const method = f.billing?.payment_method || (f.schedule.some((s) => s.method === "wire") ? "wire" : f.schedule.length ? "card / ACH (Stripe)" : null);
  const savedMethod = f.billing?.card_brand ? `${f.billing.card_brand}${f.billing.card_saved_at ? ` · saved ${day(f.billing.card_saved_at)}` : ""}` : c.stripe_payment_method_id ? "Saved in Stripe" : "None saved";
  const renewal = d?.billing_cadence === "annual" && d?.annual_anchor_date
    ? (() => { const a = localDay(d.annual_anchor_date)!; while (a.getTime() < now) a.setFullYear(a.getFullYear() + 1); return a; })() : null;
  const gStart = d?.guarantee_started_at ? Date.parse(d.guarantee_started_at) : null;
  const gDay = gStart ? Math.min(90, Math.max(0, Math.floor((now - gStart) / 86_400_000))) : null;
  const status = c.former_client_at ? "Former" : c.billing_paused_at || d?.work_paused_at ? "Paused" : "Current";

  const viewDoc = async () => {
    if (!d?.id) return;
    setBusy("doc");
    const tab = window.open("about:blank", "_blank");
    const { data, error } = await supabase.functions.invoke("get-signed-agreement", { body: { deal_id: d.id } });
    setBusy(null);
    const url = (data as any)?.url;
    if (error || !url) { tab?.close(); return toast.error((await fnError(error, data)) || "No signed agreement on file yet"); }
    if (tab) { tab.opener = null; tab.location.href = url; } else window.location.href = url;
  };
  const loginLink = async (action: "email" | "link") => {
    setBusy(action);
    const { data, error } = await supabase.functions.invoke("prospect-login", { body: { client_id: clientId, action } });
    setBusy(null);
    const err = await fnError(error, data);
    if (err) return toast.error(err);
    if (action === "link") {
      const link = (data as any)?.link;
      if (!link) return toast.error("Couldn't create a link. Try again.");
      try { await navigator.clipboard.writeText(link); toast.success("Set-password link copied"); }
      catch { window.prompt("Copy this set-password link:", link); }
    } else toast.success(`Setup email sent to ${(data as any)?.email}`);
    reload();
  };
  const setFormer = async (toFormer: boolean) => {
    const reason = toFormer ? window.prompt(`Why is ${c.business_name} a former client? (optional)`) : null;
    if (toFormer && reason === null) return;
    const { error } = await (supabase as any).from("clients").update({ former_client_at: toFormer ? new Date().toISOString() : null, former_client_reason: toFormer ? reason || null : null }).eq("id", clientId);
    if (error) return toast.error(error.message);
    // Dec 18 2026: their future check-ins end too (Zoom deleted, no cancellation emails).
    const ended = toFormer ? await endClientCheckins(clientId).catch(() => 0) : 0;
    toast.success(toFormer ? `Marked former${ended ? ` · ${ended} upcoming check-in${ended === 1 ? "" : "s"} cancelled` : ""} · hand-back checklist added to their file` : "Marked current. Set up their check-ins again from Account settings → Recurring Meetings.");
    reload();
  };
  const saveNotes = async () => {
    setBusy("notes");
    const { error } = await (supabase as any).from("clients").update({ notes }).eq("id", clientId);
    setBusy(null);
    error ? toast.error(error.message) : toast.success("Notes saved");
  };
  // Dec 18 2026: firm accounts open in /firm; only clients without one still use the old workspace (being retired).
  const openApp = () => {
    if (c.firm_type) { try { sessionStorage.setItem("nl-firm-last", clientId); } catch { /* storage off */ } navigate("/firm"); return; }
    setViewMode("workspace"); setActiveClientId(clientId); navigate("/dashboard");
  };

  return (
    <div className="space-y-4">
      <Link to="/admin/won-clients" className="inline-flex items-center gap-1 text-xs text-white/50 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> All clients</Link>
      <div className={`${card} flex flex-wrap items-start justify-between gap-3`}>
        <div className="flex items-center gap-3">
          {lead?.logo_url && <img src={lead.logo_url} alt="" className="h-10 w-10 rounded-lg object-contain bg-white/5" />}
          <div>
            <h1 className="text-lg font-semibold text-white">{c.business_name}</h1>
            <p className="text-xs text-white/50">{PKG[d?.package] || d?.package || "No package"} · {status}{c.former_client_reason ? ` — ${c.former_client_reason}` : ""}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Dec 16 2026: Activation Meeting (4) opens on this client's own record (filled from Discovery Meeting (1), Onboarding Prep (2) and Pay & Sign (3)). */}
          {d?.fully_activated_at
            ? <Button size="sm" variant="outline" className="h-8 border-white/10 text-white/80" onClick={() => navigate(`/admin/firm-activation/${clientId}`)}>Activation Meeting (4) (live {day(d.fully_activated_at)})</Button>
            : <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => navigate(`/admin/firm-activation/${clientId}`)}>Activate · Activation Meeting (4)</Button>}
          <Button size="sm" variant="outline" className="h-8 border-white/10 text-white/80" onClick={openApp}><ExternalLink className="h-3.5 w-3.5 mr-1" /> Open their app</Button>
          <Button size="sm" variant="outline" className="h-8 border-white/10 text-white/80" onClick={() => navigate(`/admin/clients/${clientId}`)}>Account settings</Button>
          <Button size="sm" variant="ghost" className="h-8 text-white/50" onClick={() => setFormer(!c.former_client_at)}>{c.former_client_at ? "Mark current" : "Mark former"}</Button>
        </div>
      </div>

      {hist ? <ClientJourney h={hist} /> : <div className={`${card} text-xs text-white/45`}>Loading the full history…</div>}

      {/* Payments: what's due */}
      <div className="grid sm:grid-cols-3 gap-3">
        <div className={card}>
          <p className={h2}>Next payment</p>
          {next ? <><Countdown to={dueAt(next.due_date)} className="text-lg" /><p className="text-sm text-white/80 mt-1">{usd(next.amount)} · {next.label || next.kind} · {day(next.due_date)}</p>
            <p className="text-xs text-white/40">{next.method === "wire" ? "By wire" : "Automatic charge"}{next.status === "failed" ? ` · last attempt failed${next.failure_reason ? `: ${next.failure_reason}` : ""}` : ""}</p></>
            : <p className="text-sm text-white/45">Nothing due.</p>}
        </div>
        <div className={card}>
          <p className={h2}>{renewal ? "Annual renewal" : "Made-it-back (90 days)"}</p>
          {renewal ? <><Countdown to={renewal} label="Renews" className="text-lg" /><p className="text-sm text-white/70 mt-1">{day(renewal.toISOString())}</p></>
            : d?.package === "growth" && gDay != null ? <><p className="text-lg font-semibold text-white">{d.made_back_at ? "Made it back ✓" : `Day ${gDay} of 90`}</p>
              <p className="text-xs text-white/45">{d.made_back_at ? `Confirmed ${day(d.made_back_at)}` : `Ends ${day(d.guarantee_ends_at)}`}</p></>
            : <p className="text-sm text-white/45">—</p>}
        </div>
        <div className={card}>
          <p className={h2}>Paid to date</p>
          <p className="text-lg font-semibold text-white">{usd(lifetime)}</p>
          <p className="text-xs text-white/45">{paid.length} payment{paid.length === 1 ? "" : "s"} · {open.length} scheduled</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <div className={card}>
          <p className={h2}>Business</p>
          <div className="grid grid-cols-2 gap-3">
            <Field k="Legal name" v={c.legal_business_name || c.business_name} />
            <Field k="Firm type" v={c.firm_type || firm?.firm_type || lead?.niche} />
            <Field k="Website" v={c.website_url || lead?.website || firm?.website ? <a className="text-sky-300 hover:underline" href={String(c.website_url || lead?.website || firm?.website || "").startsWith("http") ? (c.website_url || lead?.website || firm?.website) : `https://${c.website_url || lead?.website || firm?.website}`} target="_blank" rel="noreferrer">{c.website_url || lead?.website || firm?.website}</a> : null} />
            <Field k="Location" v={c.primary_location || [lead?.street_address, lead?.city, lead?.state].filter(Boolean).join(", ") || [firm?.city, firm?.state].filter(Boolean).join(", ")} />
            <Field k="AUM" v={firm?.aum ? usd(firm.aum) : null} />
            <Field k="Advisors / staff" v={firm?.total_reps || firm?.employees ? `${firm?.total_reps ?? "—"} advisors · ${firm?.employees ?? "—"} staff` : null} />
            <Field k="Avg client value" v={d?.avg_client_value ? usd(d.avg_client_value) : c.avg_deal_value ? usd(c.avg_deal_value) : null} />
            <Field k="Custodians" v={Array.isArray(firm?.custodians) ? firm.custodians.join(", ") : firm?.custodians} />
            <Field k="CRD" v={lead?.crd || firm?.crd} />
            <Field k="Their CRM" v={f.crm.provider ? `${f.crm.provider}${f.crm.status ? ` · ${f.crm.status}` : ""}` : f.crm.mode === "native" ? "Uses the NewLight app CRM" : Array.isArray(firm?.technology_tags) ? firm.technology_tags.join(", ") : null} />
          </div>
        </div>
        <div className={card}>
          <p className={h2}>Deal</p>
          <div className="grid grid-cols-2 gap-3">
            <Field k="Package" v={PKG[d?.package] || d?.package} />
            <Field k="Billing" v={d?.billing_cadence === "annual" ? "Annual" : "Monthly"} />
            <Field k="Setup fee" v={d?.initial_fee != null ? usd(d.initial_fee) : null} />
            <Field k={d?.billing_cadence === "annual" ? "Annual amount" : "Monthly"} v={d?.billing_cadence === "annual" ? usd(d?.annual_amount_first) : d?.recurring_fee != null ? usd(d.recurring_fee) : null} />
            <Field k="Signed & paid" v={day(d?.paid_signed_at)} />
            <Field k="Live · Activation Meeting (4)" v={day(d?.fully_activated_at)} />
            <Field k="Salesman" v={f.salesman} />
            <Field k="Commission" v={f.commission ? `${usd(f.commission.owed)} owed · ${usd(f.commission.paid)} paid` : null} />
            <Field k="Payment type" v={method} />
            <Field k="Saved method" v={savedMethod} />
          </div>
        </div>
      </div>

      {/* Dec 18 2026 (Niko): a former client gets everything we built or ran handed back. */}
      {c.former_client_at && <HandBack clientId={clientId} />}
      <SalesmanCommissionCard deal={d} clientStatus={{ former: !!c.former_client_at, paused: !!c.billing_paused_at }} />

      <div className={card}>
        <p className={h2}>Payments</p>
        {f.schedule.length === 0 ? <ExampleRows note="No payment schedule yet. Payments show like this:" rows={[{ primary: "Setup fee", secondary: "Card / ACH", meta: "$10,000 · Paid Dec 5" }, { primary: "Monthly retainer", secondary: "Card / ACH", meta: "$5,000 · in 25d" }]} /> : (
          <table className="w-full text-sm"><tbody>
            {f.schedule.map((s) => {
              const isPaid = s.paid_at || s.status === "paid";
              return (
                <tr key={s.id} className="border-t border-white/5">
                  <td className="py-2 text-white/85">{s.label || s.kind}</td>
                  <td className="text-white/55">{day(s.due_date)}</td>
                  <td className="text-white/55">{s.method === "wire" ? "Wire" : "Card / ACH"}</td>
                  <td className="text-right text-white">{usd(s.amount)}</td>
                  <td className="text-right pl-3 w-40">{isPaid ? <span className="text-emerald-300 text-xs">Paid {day(s.paid_at)}</span>
                    : ["cancelled", "waived"].includes(s.status) ? <span className="text-white/35 text-xs">{s.status}</span>
                    : <Countdown to={dueAt(s.due_date)} className="text-xs" />}</td>
                </tr>
              );
            })}
          </tbody></table>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <div className={card}>
          <p className={h2}>People</p>
          {f.people.length === 0 ? <ExampleRows note="No contacts on file yet:" rows={[{ primary: "Dana Lee · Owner", secondary: "dana@summitwealth.com · (714) 555-0142" }]} /> : (
            <ul className="space-y-2">
              {f.people.map((p, i) => (
                <li key={i} className="text-sm">
                  <span className="text-white">{p.name}</span> <span className="text-white/40 text-xs">· {p.role}</span>
                  <div className="flex flex-wrap gap-3 text-xs text-white/60">
                    {p.email && <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1 hover:text-white"><Mail className="h-3 w-3" />{p.email}</a>}
                    {p.phone && <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1 hover:text-white"><Phone className="h-3 w-3" />{p.phone}</a>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={card}>
          <p className={h2}>Signed documents</p>
          {f.documents.length === 0 ? <ExampleRows note="Nothing signed yet. Signed documents show like this:" rows={[{ primary: "Service Agreement — Growth", secondary: "Signed by Dana Lee · Dec 5, 10:31 AM · IP 72.14.x.x", meta: "completed" }]} /> : (
            <ul className="space-y-2">
              {f.documents.map(({ env, signatures }) => (
                <li key={env.id} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-white/50" />{env.title}</span>
                    <span className={`text-xs ${env.status === "completed" ? "text-emerald-300" : "text-white/45"}`}>{env.status}</span>
                  </div>
                  {signatures.map((s: any) => (
                    <p key={s.id} className="text-[11px] text-white/45">Signed by {s.signer_name} ({s.signer_email}) · {when(s.signed_at)}{s.ip_address ? ` · IP ${s.ip_address}` : ""}</p>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {d?.id && <Button size="sm" variant="outline" className="h-7 mt-3 text-xs border-white/10 text-white/80" disabled={busy === "doc"} onClick={viewDoc}>View signed agreement (PDF)</Button>}
        </div>
      </div>

      {hist && <>
        <ClientVault clientId={clientId} meetings={hist.meetings} onChange={() => loadClientHistory(f, clientId).then(setHist).catch(() => {})} />
        <ClientForms h={hist} />
        <ClientMeetings h={hist} clientId={clientId} clientName={c.business_name || "client"} onChange={() => loadClientHistory(f, clientId).then(setHist).catch(() => {})} />
        <ClientInteractions h={hist} />
      </>}

      <div className="grid lg:grid-cols-2 gap-3">
        <div className={card}>
          <p className={h2}>App access</p>
          <Field k="Login email" v={f.login.email} />
          <p className="text-xs text-white/45 mt-1">{f.login.lastLogin ? `Last login ${when(f.login.lastLogin)}` : f.login.status === "login_sent" ? "Setup link sent — not logged in yet" : "Login not sent yet"}</p>
          <div className="flex gap-2 mt-3">
            <Button size="sm" className="h-7 text-xs" disabled={!!busy} onClick={() => loginLink("email")}><KeyRound className="h-3 w-3 mr-1" /> Email setup link</Button>
            <Button size="sm" variant="outline" className="h-7 text-xs border-white/10 text-white/80" disabled={!!busy} onClick={() => loginLink("link")}>Copy link</Button>
          </div>
        </div>
        <div className={card}>
          <p className={h2}>Notes</p>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4}
            className="w-full rounded-lg bg-white/[0.04] border border-white/10 p-2 text-sm text-white" placeholder="Anything about this client…" />
          <Button size="sm" className="h-7 mt-2 text-xs" disabled={busy === "notes"} onClick={saveNotes}>Save notes</Button>
        </div>
      </div>
    </div>
  );
}
