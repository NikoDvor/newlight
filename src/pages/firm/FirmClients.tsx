import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Phone, Mail, MapPin, CalendarCheck, MessageSquare, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./firmCtx";
import { useFirmData, PageHeader, card, money, db, inputCls, Empty, NotReady, type Household } from "./firmUi";
import { VaultList } from "./FirmVault";

const STATUS = [{ k: "client", l: "Clients" }, { k: "prospect", l: "Prospects" }, { k: "former", l: "Former" }];
// Recruiters (Dec 22 2026): the same pages hold candidates (people) and hiring firms (businesses), switched at the top.
export type Side = "candidate" | "firm";
export function sideWords(firmType: string, side: Side, words: { clients: string; client: string; value: string }) {
  if (firmType !== "recruiter") return { clients: words.clients, client: words.client, value: words.value, status: STATUS, one: words.client, review: "Next review", namePh: `${words.client} name (e.g. The Smith Family)` };
  return side === "firm"
    ? { clients: "Hiring Firms", client: "Hiring firm", value: "Fees billed", status: [{ k: "client", l: "Clients" }, { k: "prospect", l: "Prospects" }, { k: "former", l: "Former" }], one: "Client", review: "Next check-in", namePh: "Company name" }
    : { clients: "Candidates", client: "Candidate", value: "Expected fee", status: [{ k: "client", l: "Placed" }, { k: "prospect", l: "In process" }, { k: "former", l: "Past" }], one: "Placed", review: "Next check-in", namePh: "Candidate's full name" };
}
export const onSide = (firmType: string, side: Side, kind: string) => firmType !== "recruiter" || (side === "firm" ? kind === "business" : kind !== "business");
const pill = (s: string) => s === "client" ? "bg-emerald-500/15 text-emerald-300" : s === "prospect" ? "bg-sky-500/15 text-sky-300" : "bg-white/10 text-white/50";

export default function FirmClients() {
  const { firm, words } = useFirm();
  const d = useFirmData(firm.id);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("client");
  const [adding, setAdding] = useState(false);
  const [params] = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(params.get("open"));
  useEffect(() => { const id = params.get("open"); if (id) setOpenId(id); }, [params]);
  const rec = firm.firm_type === "recruiter";
  const [side, setSide] = useState<Side>(params.get("side") === "firms" ? "firm" : "candidate");
  const L = sideWords(firm.firm_type, side, words);
  const mine = useMemo(() => d.households.filter((h) => onSide(firm.firm_type, side, h.kind)), [d.households, side, firm.firm_type]);

  const list = useMemo(() => mine
    .filter((h) => h.status === tab)
    .filter((h) => !q || `${h.name} ${h.primary_email || ""} ${h.city || ""}`.toLowerCase().includes(q.toLowerCase())), [mine, tab, q]);

  if (d.missing) return <><PageHeader title={rec ? "Candidates & Hiring Firms" : words.clients} /><NotReady /></>;
  const open = d.households.find((h) => h.id === openId) || null;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title={rec ? "Candidates & Hiring Firms" : words.clients} sub={rec ? "Every candidate and hiring firm: people, placements, documents and contact history." : `Every ${words.client.toLowerCase()}, their people, ${words.holdings.toLowerCase()} and documents.`}>
        <Button onClick={() => setAdding(true)} className="bg-[hsl(211,96%,55%)] hover:bg-[hsl(211,96%,50%)]"><Plus className="h-4 w-4 mr-1" /> Add {L.client.toLowerCase()}</Button>
      </PageHeader>
      {rec && (
        <div className="mb-3 inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {(["candidate", "firm"] as Side[]).map((k) => (
            <button key={k} onClick={() => { setSide(k); setTab("client"); }} className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${side === k ? "bg-white/10 text-white" : "text-white/55 hover:text-white"}`}>
              {k === "firm" ? "Hiring Firms" : "Candidates"} <span className="text-white/40">{d.households.filter((h) => onSide(firm.firm_type, k, h.kind)).length}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {L.status.map((s) => (
          <button key={s.k} onClick={() => setTab(s.k)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${tab === s.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)] text-white" : "border-white/10 text-white/60 hover:text-white"}`}>
            {s.l} <span className="text-white/40">{mine.filter((h) => h.status === s.k).length}</span>
          </button>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-white/30" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className={`${inputCls} pl-9`} />
        </div>
      </div>
      {d.loading ? <p className="text-sm text-white/40">Loading…</p> : list.length === 0 ? (
        <Empty title={`No ${L.status.find((s) => s.k === tab)?.l.toLowerCase()} ${rec ? L.clients.toLowerCase() + " " : ""}yet`} body={`Add one, or bring them over from your current ${rec ? "ATS" : "CRM"}.`} />
      ) : (
        <>
        {/* Phones: one card per ${words.client}; the full table from tablet width up. */}
        <div className="space-y-2 md:hidden">
          {list.map((h) => {
            const due = h.last_review_at && h.review_every_months ? new Date(new Date(h.last_review_at).setMonth(new Date(h.last_review_at).getMonth() + h.review_every_months)) : null;
            const late = !!due && due < new Date();
            return (
              <button key={h.id} onClick={() => setOpenId(h.id)} className={`${card} block w-full p-3 text-left`}>
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{h.name}</span><span className="block truncate text-[11px] text-white/45">{[h.city, h.state].filter(Boolean).join(", ") || "—"}</span></span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${pill(h.status)}`}>{h.status === "client" ? L.one : h.stage || h.status}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/60">
                  <span className="tabular-nums text-white/85">{money(h.value_amount)}</span>
                  <span>Last contact {h.last_contact_at ? new Date(h.last_contact_at).toLocaleDateString([], { month: "short", day: "numeric" }) : "never"}</span>
                  {due && <span className={late ? "text-rose-300" : ""}>{rec ? "Check-in" : "Review"} {due.toLocaleDateString([], { month: "short", day: "numeric" })}{late ? " · overdue" : ""}</span>}
                </div>
              </button>
            );
          })}
        </div>
        <div className={`${card} hidden overflow-x-auto md:block`}>
          <div className="grid min-w-[760px] grid-cols-[minmax(220px,2fr)_1fr_110px_120px_120px_110px] gap-3 border-b border-white/10 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-white/40">
            <span>{L.client}</span><span>Contact</span><span className="text-right">{L.value}</span><span>Last contact</span><span>{L.review}</span><span className="text-right">Stage</span>
          </div>
          {list.map((h) => {
            const initials = h.name.replace(/^the\s+/i, "").split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
            const due = h.last_review_at && h.review_every_months ? new Date(new Date(h.last_review_at).setMonth(new Date(h.last_review_at).getMonth() + h.review_every_months)) : null;
            const late = !!due && due < new Date();
            const quiet = !h.last_contact_at || Date.now() - new Date(h.last_contact_at).getTime() > 90 * 864e5;
            const dt = (d: Date) => d.toLocaleDateString([], { month: "short", day: "numeric", year: "2-digit" });
            return (
              <button key={h.id} onClick={() => setOpenId(h.id)} className="grid w-full min-w-[760px] grid-cols-[minmax(220px,2fr)_1fr_110px_120px_120px_110px] items-center gap-3 border-t border-white/[0.05] px-4 py-2.5 text-left hover:bg-white/[0.04]">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: "linear-gradient(135deg, hsla(197,92%,68%,.35), hsla(217,90%,58%,.35))" }}>{initials}</span>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{h.name}</span><span className="block truncate text-[11px] text-white/45">{[h.city, h.state].filter(Boolean).join(", ") || "—"}{h.source ? ` · ${h.source}` : ""}</span></span>
                </span>
                <span className="min-w-0 truncate text-[12px] text-white/60">{h.primary_email || h.primary_phone || "—"}</span>
                <span className="text-right text-sm tabular-nums text-white/85">{money(h.value_amount)}</span>
                <span className={`text-[12px] ${quiet ? "text-amber-300" : "text-white/60"}`}>{h.last_contact_at ? dt(new Date(h.last_contact_at)) : "Never"}{quiet ? " · quiet" : ""}</span>
                <span className={`text-[12px] ${late ? "text-rose-300" : "text-white/60"}`}>{due ? dt(due) : "—"}{late ? " · overdue" : ""}</span>
                <span className="text-right"><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${pill(h.status)}`}>{h.status === "client" ? L.one : h.stage || h.status}</span></span>
              </button>
            );
          })}
        </div>
        </>
      )}
      <AddHousehold open={adding} onClose={() => setAdding(false)} onSaved={d.reload} side={side} />
      <HouseholdSheet h={open} onClose={() => setOpenId(null)} data={d} />
    </div>
  );
}

function AddHousehold({ open, onClose, onSaved, side = "candidate" }: { open: boolean; onClose: () => void; onSaved: () => void; side?: Side }) {
  const { firm, words } = useFirm();
  const L = sideWords(firm.firm_type, side, words);
  const kind = firm.firm_type === "recruiter" ? (side === "firm" ? "business" : "individual") : undefined;
  const { user } = useWorkspace();
  const [f, setF] = useState({ name: "", status: "prospect", primary_email: "", primary_phone: "", city: "", state: "", value_amount: "" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.name.trim()) return;
    setSaving(true);
    const { error } = await db.from("firm_households").insert({
      client_id: firm.id, name: f.name.trim(), status: f.status, ...(kind ? { kind } : {}), primary_email: f.primary_email || null, primary_phone: f.primary_phone || null,
      city: f.city || null, state: f.state || null, value_amount: f.value_amount ? Number(f.value_amount.replace(/[$,]/g, "")) : null, created_by: user?.id,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    setF({ name: "", status: "prospect", primary_email: "", primary_phone: "", city: "", state: "", value_amount: "" });
    onSaved(); onClose(); toast.success("Added");
  };
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-[hsl(220,35%,12%)] border-white/10 text-white">
        <DialogHeader><DialogTitle>Add {L.client.toLowerCase()}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Input className={`${inputCls} col-span-2`} placeholder={L.namePh} value={f.name} onChange={(e) => set("name", e.target.value)} />
          <div className="col-span-2 flex gap-2">
            {L.status.map((s) => <button key={s.k} type="button" onClick={() => set("status", s.k)} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs ${f.status === s.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)]" : "border-white/10 text-white/60"}`}>{s.l.replace(/s$/, "")}</button>)}
          </div>
          <Input className={inputCls} placeholder="Email" value={f.primary_email} onChange={(e) => set("primary_email", e.target.value)} />
          <Input className={inputCls} placeholder="Phone" value={f.primary_phone} onChange={(e) => set("primary_phone", e.target.value)} />
          <Input className={inputCls} placeholder="City" value={f.city} onChange={(e) => set("city", e.target.value)} />
          <Input className={inputCls} placeholder="State" value={f.state} onChange={(e) => set("state", e.target.value)} />
          <Input className={`${inputCls} col-span-2`} placeholder={L.value} value={f.value_amount} onChange={(e) => set("value_amount", e.target.value)} />
        </div>
        <Button onClick={save} disabled={saving || !f.name.trim()} className="bg-[hsl(211,96%,55%)]">{saving ? "Saving…" : "Save"}</Button>
      </DialogContent>
    </Dialog>
  );
}

function HouseholdSheet({ h, onClose, data }: { h: Household | null; onClose: () => void; data: ReturnType<typeof useFirmData> }) {
  const { firm, words } = useFirm();
  const [tab, setTab] = useState("people");
  const [m, setM] = useState({ full_name: "", relationship: "", birth_date: "" });
  const rec = firm.firm_type === "recruiter";
  const [p, setP] = useState({ label: "", provider: "", number_last4: "", value_amount: "", premium_amount: "", opened_at: "", renewal_at: "", kind: rec ? "placement" : firm.firm_type === "insurance" ? "policy" : "account" });
  const [notes, setNotes] = useState<string | null>(null);
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const [activity, setActivity] = useState<{ meetings: any[]; items: any[] } | null>(null);
  const hid = h?.id;
  useEffect(() => {
    setEdit(null); setActivity(null);
    if (!hid) return;
    Promise.all([
      db.from("firm_meetings").select("id, kind, starts_at, outcome, next_stage, objections, notes").eq("household_id", hid).order("starts_at", { ascending: false }).limit(50),
      db.from("firm_monitor_items").select("id, kind, title, due_at, status, created_at").eq("household_id", hid).order("created_at", { ascending: false }).limit(50),
    ]).then(([m, i]: any[]) => setActivity({ meetings: m.data || [], items: i.data || [] }));
  }, [hid]);
  if (!h) return null;
  const members = data.members.filter((x) => x.household_id === h.id);
  const isFirm = rec && h.kind === "business";
  // A hiring firm's placements are the candidates' placements made with it (matched on the firm's name).
  const holdings = isFirm ? data.holdings.filter((x) => x.kind === "placement" && (x.provider || "").trim().toLowerCase() === h.name.trim().toLowerCase()) : data.holdings.filter((x) => x.household_id === h.id);
  const L = sideWords(firm.firm_type, isFirm ? "firm" : "candidate", words);
  const num = (v: string) => (v ? Number(v.replace(/[$,]/g, "")) : null);
  const upd = async (patch: Partial<Household>, msg: string) => {
    const { error } = await db.from("firm_households").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", h.id);
    if (error) return toast.error(error.message);
    toast.success(msg); data.reload();
  };
  const addMember = async () => {
    if (!m.full_name.trim()) return;
    const { error } = await db.from("firm_household_members").insert({ client_id: firm.id, household_id: h.id, full_name: m.full_name.trim(), relationship: m.relationship || null, birth_date: m.birth_date || null });
    if (error) return toast.error(error.message);
    setM({ full_name: "", relationship: "", birth_date: "" }); data.reload();
  };
  // Dec 30 2026: a fee typed as "8%" is worked out from the basis (T12 production or salary).
  const feeOf = (v: string, basis: number | null) => { const m = String(v).match(/^\s*([\d.]+)\s*%\s*$/); return m ? (basis ? Math.round(basis * Number(m[1])) / 100 : null) : num(v); };
  const addHolding = async () => {
    if (!p.label.trim()) return;
    const last4 = p.number_last4.replace(/[^0-9A-Za-z]/g, "").slice(-4);
    const { error } = await db.from("firm_holdings").insert(p.kind === "placement" ? {
      client_id: firm.id, household_id: h.id, kind: "placement", label: p.label.trim(), provider: p.provider || null,
      value_amount: num(p.value_amount), premium_amount: feeOf(p.premium_amount, num(p.value_amount)), opened_at: p.opened_at || null, renewal_at: p.renewal_at || null,
      notes: /%/.test(p.premium_amount) ? `Fee ${p.premium_amount.trim()} of the basis` : null,
      status: p.opened_at && new Date(p.opened_at) <= new Date() ? "guarantee" : "offer_accepted",
    } : {
      client_id: firm.id, household_id: h.id, kind: p.kind, label: p.label.trim(), provider: p.provider || null, number_last4: last4 || null,
      value_amount: num(p.value_amount), renewal_at: p.renewal_at || null, status: p.kind === "policy" ? "in_force" : "active",
    });
    if (error) return toast.error(/kind/.test(error.message) ? "Placements need a database update first (NewLight is applying it)." : error.message);
    setP({ ...p, label: "", provider: "", number_last4: "", value_amount: "", premium_amount: "", opened_at: "", renewal_at: "" }); data.reload();
  };
  const del = async (table: string, id: string) => { const { error } = await db.from(table).delete().eq("id", id); if (error) toast.error(error.message); else data.reload(); };
  const tabs = [{ k: "people", l: isFirm ? "Contacts" : rec ? "Candidate" : "People" }, { k: "holdings", l: words.holdings }, { k: "activity", l: "Activity" }, { k: "details", l: "Details" }, { k: "vault", l: "Documents" }, { k: "notes", l: "Notes" }];
  const FIELDS: { k: keyof Household; l: string; type?: string }[] = [
    { k: "name", l: "Name" }, { k: "primary_email", l: "Email" }, { k: "primary_phone", l: "Phone" }, { k: "city", l: "City" }, { k: "state", l: "State" },
    { k: "source", l: "Source" }, { k: "value_amount", l: L.value, type: "number" }, { k: "review_every_months", l: rec ? "Check in every (months)" : "Review every (months)", type: "number" },
  ];
  const saveEdit = async () => {
    if (!edit) return;
    const patch: Record<string, any> = {};
    for (const f of FIELDS) { const v = (edit[f.k as string] ?? "").trim(); patch[f.k as string] = f.type === "number" ? (v ? Number(v.replace(/[$,]/g, "")) : null) : (v || null); }
    if (!patch.name) return toast.error("Name can't be empty");
    await upd(patch as Partial<Household>, "Details saved"); setEdit(null);
  };

  return (
    <Sheet open={!!h} onOpenChange={(o) => { if (!o) { onClose(); setNotes(null); } }}>
      <SheetContent className="w-full sm:max-w-xl bg-[hsl(220,35%,11%)] border-white/10 text-white overflow-y-auto">
        <SheetHeader><SheetTitle className="text-white">{h.name}</SheetTitle></SheetHeader>
        <div className="mt-2 flex flex-wrap gap-3 text-xs text-white/60">
          {h.primary_phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{h.primary_phone}</span>}
          {h.primary_email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{h.primary_email}</span>}
          {(h.city || h.state) && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{[h.city, h.state].filter(Boolean).join(", ")}</span>}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className={`${card} p-3`}><p className="text-[10px] uppercase text-white/45">{L.value}</p><p className="text-sm font-bold">{money(h.value_amount)}</p></div>
          <div className={`${card} p-3`}><p className="text-[10px] uppercase text-white/45">Last contact</p><p className="text-sm font-bold">{h.last_contact_at?.slice(0, 10) || "—"}</p></div>
          <div className={`${card} p-3`}><p className="text-[10px] uppercase text-white/45">{rec ? "Last check-in" : "Last review"}</p><p className="text-sm font-bold">{h.last_review_at?.slice(0, 10) || "—"}</p></div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => upd({ last_contact_at: new Date().toISOString() }, "Contact logged")}><MessageSquare className="h-3.5 w-3.5 mr-1" /> Log contact</Button>
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => upd({ last_review_at: new Date().toISOString(), last_contact_at: new Date().toISOString() }, rec ? "Check-in logged" : "Review logged")}><CalendarCheck className="h-3.5 w-3.5 mr-1" /> {rec ? "Log check-in" : "Log review"}</Button>
          {h.status !== "client" && <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => upd({ status: "client" }, `Marked as ${L.one.toLowerCase()}`)}>Mark as {rec ? L.one.toLowerCase() : "client"}</Button>}
          {h.status === "client" && <Button size="sm" variant="ghost" className="text-white/50" onClick={() => upd({ status: "former" }, "Marked as former")}>Mark as former</Button>}
        </div>
        <div className="mt-5 flex gap-1 border-b border-white/10">
          {tabs.map((t) => <button key={t.k} onClick={() => setTab(t.k)} className={`px-3 py-2 text-xs font-semibold border-b-2 -mb-px ${tab === t.k ? "border-[hsl(211,96%,60%)] text-white" : "border-transparent text-white/50"}`}>{t.l}</button>)}
        </div>
        {tab === "people" && (
          <div className="mt-4 space-y-2">
            {members.map((x) => (
              <div key={x.id} className={`${card} px-3 py-2 flex items-center justify-between`}>
                <div><p className="text-sm">{x.full_name}</p><p className="text-[11px] text-white/45">{[x.relationship, x.birth_date && `born ${x.birth_date}`].filter(Boolean).join(" · ")}</p></div>
                <button onClick={() => del("firm_household_members", x.id)} className="text-white/30 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-3">
              <Input className={inputCls} placeholder="Full name" value={m.full_name} onChange={(e) => setM({ ...m, full_name: e.target.value })} />
              <Input className={inputCls} placeholder={isFirm ? "Title (e.g. Hiring manager)" : rec ? "Role or note" : "Relationship"} value={m.relationship} onChange={(e) => setM({ ...m, relationship: e.target.value })} />
              {/* Recruiters never store a candidate's birth date (age can't factor into hiring). */}
              {!rec && <Input className={inputCls} type="date" value={m.birth_date} onChange={(e) => setM({ ...m, birth_date: e.target.value })} />}
            </div>
            <Button size="sm" onClick={addMember} disabled={!m.full_name.trim()} className="bg-[hsl(211,96%,55%)]">{isFirm ? "Add contact" : "Add person"}</Button>
          </div>
        )}
        {tab === "holdings" && rec && (
          <div className="mt-4 space-y-2">
            {holdings.map((x: any) => (
              <div key={x.id} className={`${card} px-3 py-2 flex items-center justify-between`}>
                <div>
                  <p className="text-sm">{x.label} <span className="text-white/45">· {isFirm ? (data.households.find((c) => c.id === x.household_id)?.name || "Candidate") : x.provider || "Hiring firm"}</span></p>
                  <p className="text-[11px] text-white/45">{[x.status.replace(/_/g, " "), x.opened_at && `started ${x.opened_at}`, x.renewal_at && `guarantee ends ${x.renewal_at}`, x.value_amount && `salary ${money(x.value_amount)}`].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-3"><span className="text-sm">{money(x.premium_amount)}</span>
                  {!isFirm && <button onClick={() => del("firm_holdings", x.id)} className="text-white/30 hover:text-red-300"><Trash2 className="h-4 w-4" /></button>}</div>
              </div>
            ))}
            {!holdings.length && <p className="text-sm text-white/45">No placements yet.</p>}
            {isFirm ? <p className="text-[11px] text-white/40">Placements are added on each candidate's file, with this firm's name as the hiring firm.</p> : <>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Input className={inputCls} placeholder="Role (e.g. Lead Advisor)" value={p.label} onChange={(e) => setP({ ...p, label: e.target.value })} />
                <Input className={inputCls} list="nl-hiring-firms" placeholder="Hiring firm" value={p.provider} onChange={(e) => setP({ ...p, provider: e.target.value })} />
                <datalist id="nl-hiring-firms">{data.households.filter((x) => x.kind === "business").map((x) => <option key={x.id} value={x.name} />)}</datalist>
                <Input className={inputCls} placeholder="Fee basis: T12 production or salary" value={p.value_amount} onChange={(e) => setP({ ...p, value_amount: e.target.value })} />
                <Input className={inputCls} placeholder="Placement fee ($, or % of the basis like 8%)" value={p.premium_amount} onChange={(e) => setP({ ...p, premium_amount: e.target.value })} />
                <label className="text-[11px] text-white/50">Start date<Input className={`mt-1 ${inputCls}`} type="date" value={p.opened_at} onChange={(e) => setP({ ...p, opened_at: e.target.value })} /></label>
                <label className="text-[11px] text-white/50">Guarantee ends<Input className={`mt-1 ${inputCls}`} type="date" value={p.renewal_at} onChange={(e) => setP({ ...p, renewal_at: e.target.value })} /></label>
              </div>
              <Button size="sm" onClick={addHolding} disabled={!p.label.trim()} className="bg-[hsl(211,96%,55%)]">Add placement</Button>
              <p className="text-[11px] text-white/35">Guarantee end dates show up in Check-ins & Guarantees.</p>
            </>}
          </div>
        )}
        {tab === "holdings" && !rec && (
          <div className="mt-4 space-y-2">
            {holdings.map((x) => (
              <div key={x.id} className={`${card} px-3 py-2 flex items-center justify-between`}>
                <div>
                  <p className="text-sm">{x.label} {x.number_last4 && <span className="text-white/40">••{x.number_last4}</span>}</p>
                  <p className="text-[11px] text-white/45">{[x.kind === "policy" ? "Policy" : "Account", x.provider, x.status.replace("_", " "), x.renewal_at && `renews ${x.renewal_at}`].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-3"><span className="text-sm">{money(x.value_amount)}</span>
                  <button onClick={() => del("firm_holdings", x.id)} className="text-white/30 hover:text-red-300"><Trash2 className="h-4 w-4" /></button></div>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <div className="col-span-2 flex gap-2">
                {["account", "policy"].map((k) => <button key={k} type="button" onClick={() => setP({ ...p, kind: k })} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs ${p.kind === k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.15)]" : "border-white/10 text-white/60"}`}>{k === "account" ? "Account" : "Policy"}</button>)}
              </div>
              <Input className={inputCls} placeholder={p.kind === "policy" ? "e.g. 20-yr term life" : "e.g. Joint brokerage"} value={p.label} onChange={(e) => setP({ ...p, label: e.target.value })} />
              <Input className={inputCls} placeholder={p.kind === "policy" ? "Carrier" : "Custodian"} value={p.provider} onChange={(e) => setP({ ...p, provider: e.target.value })} />
              <Input className={inputCls} placeholder="Last 4 only" maxLength={4} value={p.number_last4} onChange={(e) => setP({ ...p, number_last4: e.target.value })} />
              <Input className={inputCls} placeholder={p.kind === "policy" ? "Face amount" : "Balance"} value={p.value_amount} onChange={(e) => setP({ ...p, value_amount: e.target.value })} />
              {p.kind === "policy" && <Input className={`${inputCls} col-span-2`} type="date" value={p.renewal_at} onChange={(e) => setP({ ...p, renewal_at: e.target.value })} />}
            </div>
            <Button size="sm" onClick={addHolding} disabled={!p.label.trim()} className="bg-[hsl(211,96%,55%)]">Add {p.kind}</Button>
            <p className="text-[11px] text-white/35">Store the last 4 digits only. Never enter full account numbers or SSNs.</p>
          </div>
        )}
        {tab === "vault" && <div className="mt-4"><VaultList householdId={h.id} /></div>}
        {tab === "details" && (
          <div className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <label key={f.k as string} className="text-[11px] text-white/50">{f.l}
                  {edit ? <Input type={f.type || "text"} value={edit[f.k as string] ?? ""} onChange={(e) => setEdit({ ...edit, [f.k as string]: e.target.value })} className={`mt-1 ${inputCls}`} />
                    : <p className="mt-1 text-sm text-white/85">{f.k === "value_amount" ? money(h.value_amount) : String(h[f.k] ?? "") || "—"}</p>}
                </label>
              ))}
            </div>
            {edit ? (
              <div className="flex gap-2"><Button size="sm" onClick={saveEdit} className="bg-[hsl(211,96%,55%)]">Save</Button><Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => setEdit(null)}>Cancel</Button></div>
            ) : <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => setEdit(Object.fromEntries(FIELDS.map((f) => [f.k, h[f.k] == null ? "" : String(h[f.k])])))}>Edit details</Button>}
          </div>
        )}
        {tab === "activity" && (
          <div className="mt-4 space-y-2">
            {!activity ? <p className="text-sm text-white/40">Loading…</p> : !activity.meetings.length && !activity.items.length ? <p className="text-sm text-white/45">No meetings or tasks yet.</p> : (
              [...activity.meetings.map((m) => ({ at: m.starts_at, kind: "meeting", m })), ...activity.items.map((i) => ({ at: i.due_at || i.created_at, kind: "item", i }))]
                .sort((a, b) => String(b.at).localeCompare(String(a.at)))
                .map((e: any) => e.kind === "meeting" ? (
                  <div key={e.m.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="flex items-center justify-between"><p className="text-sm font-semibold text-white">{e.m.kind}</p><p className="text-[11px] text-white/45">{new Date(e.m.starts_at).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</p></div>
                    <p className="text-[12px] text-white/60">{e.m.outcome ? e.m.outcome.replace("_", "-") : new Date(e.m.starts_at) < new Date() ? "Outcome not logged" : "Upcoming"}{e.m.next_stage ? ` → ${e.m.next_stage}` : ""}</p>
                    {!!(e.m.objections || []).length && <p className="text-[11px] text-white/45">Objections: {e.m.objections.join(", ")}</p>}
                    {e.m.notes && <p className="mt-1 text-[12px] text-white/70">{e.m.notes}</p>}
                  </div>
                ) : (
                  <div key={e.i.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                    <p className="text-[13px] text-white/80">{e.i.title}</p>
                    <span className={`text-[10px] ${e.i.status === "open" ? "text-amber-300" : "text-white/40"}`}>{e.i.status}{e.i.due_at ? ` · ${e.i.due_at}` : ""}</span>
                  </div>
                ))
            )}
          </div>
        )}
        {tab === "notes" && (
          <div className="mt-4 space-y-2">
            <textarea value={notes ?? h.notes ?? ""} onChange={(e) => setNotes(e.target.value)} rows={8}
              className={`w-full rounded-lg border p-3 text-sm ${inputCls}`} placeholder={rec ? `Notes about this ${L.client.toLowerCase()}` : "Notes about this client"} />
            <Button size="sm" disabled={notes === null} onClick={() => upd({ notes }, "Notes saved").then(() => setNotes(null))} className="bg-[hsl(211,96%,55%)]">Save notes</Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
