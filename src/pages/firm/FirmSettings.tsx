import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Pencil, Save, X, Building2, ShieldCheck, Cpu, Palette, Phone, Package } from "lucide-react";
import { toast } from "sonner";
import { useFirm } from "./FirmLayout";
import { PageHeader, inputCls } from "./firmUi";
import { useFirmDraft } from "./firmDraftHook";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { FIRM_TYPES } from "@/lib/subAccountPlan";
import type { Firm4State } from "@/lib/firmActivation";

/**
 * Firm Settings (Dec 15 2026), like NewLight's Settings/Branding: the firm's profile, compliance contacts, software,
 * brand and phone setup, as captured on the activation. The firm and NewLight can both edit.
 */
type K = keyof Firm4State;
const SECTIONS: { k: string; l: string; icon: any; fields: { k: K; l: string; only?: "advisory" | "insurance" | "hybrid"; long?: boolean }[] }[] = [
  { k: "profile", l: "Firm profile", icon: Building2, fields: [
    { k: "business_name", l: "Firm name" }, { k: "legal_name", l: "Legal name" }, { k: "owner_name", l: "Owner" }, { k: "owner_email", l: "Owner email" },
    { k: "owner_phone", l: "Owner phone" }, { k: "website", l: "Website" }, { k: "city", l: "City" }, { k: "state", l: "State" }, { k: "crd", l: "CRD / NPN" },
    { k: "aum_or_premium", l: "AUM / premium" }, { k: "clients_count", l: "Clients" },
  ] },
  { k: "compliance", l: "Compliance", icon: ShieldCheck, fields: [
    { k: "registration", l: "Registration" }, { k: "broker_dealer", l: "Broker-dealer", only: "hybrid" }, { k: "license_states", l: "Licensed states" },
    { k: "compliance_name", l: "Compliance reviewer" }, { k: "compliance_email", l: "Reviewer email" }, { k: "approval_days", l: "Days to approve" },
    { k: "archiving_vendor", l: "Archiving vendor" }, { k: "adv_link", l: "Form ADV link", only: "advisory" }, { k: "crs_link", l: "Form CRS link", only: "advisory" },
    { k: "approval_process", l: "How approval works", long: true }, { k: "disclosures", l: "Required disclosures", long: true },
  ] },
  { k: "software", l: "Software", icon: Cpu, fields: [
    { k: "current_crm", l: "CRM" }, { k: "custodians", l: "Custodians", only: "advisory" }, { k: "portfolio_tool", l: "Portfolio tool", only: "advisory" },
    { k: "planning_tool", l: "Planning tool", only: "advisory" }, { k: "notetaker", l: "Meeting notetaker" }, { k: "esign_tool", l: "E-signature" },
    { k: "calendar_tool", l: "Calendar" }, { k: "fmo_upline", l: "FMO / IMO upline", only: "insurance" }, { k: "carriers", l: "Carriers", only: "insurance" },
  ] },
  { k: "brand", l: "Brand", icon: Palette, fields: [{ k: "brand_colors", l: "Brand colors" }, { k: "logo_url", l: "Logo link" }] },
  { k: "phone", l: "Phone, texting & email", icon: Phone, fields: [
    { k: "business_phone", l: "Business phone" }, { k: "text_number", l: "Texting number" }, { k: "quiet_hours", l: "Quiet hours" }, { k: "email_domain", l: "Sending domain" },
  ] },
];
const PKG: Record<string, string> = { growth: "Growth", command_center: "Command Center", enterprise: "Enterprise" };
const STEP: Record<number, string> = { 1: "Step One · Get found", 2: "Step Two · Fill the calendar", 3: "Step Three · Command Center" };

export default function FirmSettings() {
  const { firm, steps } = useFirm();
  const { isAdmin } = useWorkspace();
  const { draft, loading, save } = useFirmDraft(firm.id);
  const [edit, setEdit] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (draft) setForm(Object.fromEntries(Object.entries(draft).filter(([, v]) => typeof v === "string")) as Record<string, string>); }, [draft]);

  const t = firm.firm_type;
  const fits = (only?: string) => !only || (only === "hybrid" ? t === "hybrid" : only === "insurance" ? t === "insurance" || t === "hybrid" : t !== "insurance");
  const typeLabel = FIRM_TYPES.find((x) => x.k === t)?.l || "Firm";

  const onSave = async (sec: (typeof SECTIONS)[number]) => {
    setSaving(true);
    const patch = Object.fromEntries(sec.fields.map((f) => [f.k, form[f.k] || ""])) as Partial<Firm4State>;
    const { error } = await save(patch);
    setSaving(false);
    if (error) toast.error(error.message || "Couldn't save"); else { toast.success(`${sec.l} saved`); setEdit(null); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Firm Settings" sub="Your firm's profile, compliance, software, brand and phone setup. Your NewLight team sees the same.">
        {isAdmin && <Link to={`/admin/firm-activation/${firm.id}`} className="rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-white/85 hover:bg-white/[0.1]">Open full activation</Link>}
      </PageHeader>

      <div className="rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,6%,.62)] p-4 backdrop-blur-xl">
        <p className="mb-3 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70"><Package className="h-3.5 w-3.5 text-[hsl(197,92%,68%)]" /> Package</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-200">{PKG[firm.service_package || ""] || "—"}</span>
          <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/70">{typeLabel}</span>
          {steps.map((s) => <span key={s} className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200">{STEP[s]}</span>)}
        </div>
      </div>

      {loading ? <p className="text-sm text-white/40">Loading…</p> : !draft ? (
        <div className="rounded-2xl border border-white/10 bg-[hsla(222,44%,6%,.62)] p-6 text-sm text-white/60 backdrop-blur-xl">
          {isAdmin ? <>This firm has no activation record yet. <Link to={`/admin/firm-activation/${firm.id}`} className="text-[hsl(197,100%,68%)] hover:underline">Start it</Link>.</> : "Your NewLight team is finishing your setup. Your settings will show here."}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {SECTIONS.map((sec) => {
            const fields = sec.fields.filter((f) => fits(f.only)); const editing = edit === sec.k;
            return (
              <section key={sec.k} className="rounded-2xl border border-white/[0.12] bg-[hsla(222,44%,6%,.62)] p-4 backdrop-blur-xl">
                <div className="mb-3 flex items-center justify-between">
                  <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70"><sec.icon className="h-3.5 w-3.5 text-[hsl(197,92%,68%)]" /> {sec.l}</p>
                  {editing ? (
                    <div className="flex gap-1.5">
                      <button onClick={() => setEdit(null)} className="rounded-md p-1.5 text-white/50 hover:text-white" aria-label="Cancel"><X className="h-3.5 w-3.5" /></button>
                      <button disabled={saving} onClick={() => onSave(sec)} className="flex items-center gap-1 rounded-md bg-[hsl(211,96%,55%)] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50"><Save className="h-3 w-3" /> Save</button>
                    </div>
                  ) : <button onClick={() => setEdit(sec.k)} className="flex items-center gap-1 text-[11px] text-white/50 hover:text-white"><Pencil className="h-3 w-3" /> Edit</button>}
                </div>
                <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                  {fields.map((f) => (
                    <div key={f.k} className={f.long ? "sm:col-span-2" : ""}>
                      <p className="text-[10px] uppercase tracking-wider text-white/40">{f.l}</p>
                      {editing ? (
                        f.long ? <textarea value={form[f.k] || ""} onChange={(e) => setForm((o) => ({ ...o, [f.k]: e.target.value }))} rows={3} className={`mt-0.5 w-full rounded-md border px-2 py-1.5 text-sm ${inputCls}`} />
                          : <input value={form[f.k] || ""} onChange={(e) => setForm((o) => ({ ...o, [f.k]: e.target.value }))} className={`mt-0.5 w-full rounded-md border px-2 py-1 text-sm ${inputCls}`} />
                      ) : <p className={`text-sm ${(draft as any)[f.k] ? "text-white/85" : "text-white/30"} ${f.long ? "whitespace-pre-wrap" : "truncate"}`}>{(draft as any)[f.k] || "Not set"}</p>}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
