import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Target, UserPlus, Mail, Phone, Globe, MapPin, Briefcase, Sparkles, Calendar, Copy, Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { ActivationHelp } from "./ActivationHelp";
import type { StepProps } from "./activationTypes";
import { FIRM_TYPES, PACKAGES, ACCOUNT_AREAS, areaIncluded } from "@/lib/subAccountPlan";

const inputCls = "bg-white/[0.06] border-white/10 text-white placeholder:text-white/30";
const labelCls = "text-xs text-white/50 mb-1 block";
const sectionCls = "rounded-xl p-4 space-y-3";
const sectionStyle = { background: "hsla(211,96%,60%,.04)", border: "1px solid hsla(211,96%,60%,.08)" };

const MODULE_LABELS: Record<string, string> = {
  ads: "Ads & Paid Marketing",
  seo: "SEO",
  social_media: "Social Media",
  web_design: "Website & Web Design",
  crm: "CRM & Pipeline",
  calendar: "Calendar & Booking",
  automation: "Automation",
  ai_visibility: "AI Visibility",
};

interface StepQualificationProps extends StepProps {
  bookingModules?: string[];
  meeting1BookingLink?: { slug: string; ownerName: string } | null;
}

export function StepQualification({ form, set, submitting, bookingModules, meeting1BookingLink }: StepQualificationProps) {
  const preselected = bookingModules && bookingModules.length > 0 ? bookingModules : [];
  const [copied, setCopied] = useState(false);
  const meeting1Url = meeting1BookingLink
    ? `${window.location.origin}/bdr/book/${meeting1BookingLink.slug}`
    : null;
  const copyMeeting1 = () => {
    if (!meeting1Url) return;
    navigator.clipboard.writeText(meeting1Url);
    setCopied(true);
    toast.success("Booking link copied");
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="space-y-4">
      {meeting1BookingLink && meeting1Url && (
        <div
          className="rounded-xl p-3 flex items-start gap-2.5"
          style={{
            background: "hsla(211,96%,60%,.06)",
            border: "1px solid hsla(211,96%,60%,.22)",
          }}
        >
          <Calendar className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: "hsl(211,96%,66%)" }} />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color: "hsl(211,96%,72%)" }}>
              Meeting 1 Booking Link · {meeting1BookingLink.ownerName}
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <code className="text-[11px] text-white/80 bg-white/[0.06] border border-white/10 rounded px-2 py-1 truncate max-w-full">
                {meeting1Url}
              </code>
              <button
                type="button"
                onClick={copyMeeting1}
                className="inline-flex items-center gap-1 text-[10.5px] px-2 py-1 rounded border border-white/15 text-white/80 hover:bg-white/10"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy"}
              </button>
              <a
                href={meeting1Url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10.5px] px-2 py-1 rounded border border-white/15 text-white/80 hover:bg-white/10"
              >
                <ExternalLink className="h-3 w-3" /> Open
              </a>
            </div>
          </div>
        </div>
      )}


      {preselected.length > 0 && (
        <div
          className="rounded-xl p-3 flex items-start gap-2.5"
          style={{
            background: "hsla(211,96%,60%,.06)",
            border: "1px solid hsla(211,96%,60%,.22)",
          }}
        >
          <Sparkles className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: "hsl(211,96%,66%)" }} />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: "hsl(211,96%,72%)" }}>
              Suggested modules from booking
            </p>
            <div className="flex flex-wrap gap-1.5">
              {preselected.map(m => (
                <span
                  key={m}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium"
                  style={{
                    background: "hsla(211,96%,60%,.14)",
                    color: "hsl(211,96%,80%)",
                    border: "1px solid hsla(211,96%,60%,.32)",
                  }}
                >
                  {MODULE_LABELS[m] || m}
                  <span className="opacity-70">· From booking</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <ActivationHelp title="Qualification" items={[
        "Capture contact information and business overview",
        "Identify lead source and primary goal",
        "Qualify the prospect before proposal stage",
      ]} />

      {/* Firm type + package (rough draft, Dec 12 2026). Firm type picks the template; the package trims the
          Enterprise account down. Saves firm_type, service_package and active_steps as before. Required. */}
      <div className={sectionCls} style={{ ...sectionStyle, border: "1px solid hsla(211,96%,60%,.3)" }}>
        <p className="text-[10px] font-semibold text-white/60 uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles className="h-3 w-3" /> Firm type &amp; package *
        </p>

        <div>
          <label className={labelCls}>Firm type: loads their template</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {FIRM_TYPES.map((f) => {
              const on = form.firm_type === f.k;
              return (
                <button key={f.k} type="button" disabled={submitting} onClick={() => set("firm_type", f.k)}
                  className={`text-left rounded-lg border p-3 transition-colors ${on ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.12)]" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"}`}>
                  <div className="text-xs font-semibold text-white">{on ? "✓ " : ""}{f.l}</div>
                  <div className="text-[10px] text-white/45 mt-0.5">{f.blurb}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className={labelCls}>Package: what their account includes</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {PACKAGES.map((p) => {
              const on = form.service_package === p.k;
              return (
                <button key={p.k} type="button" disabled={submitting}
                  onClick={() => { set("active_steps", p.steps); set("service_package", p.k); }}
                  className={`text-left rounded-lg border p-3 transition-colors ${on ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.12)]" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"}`}>
                  <div className="text-xs font-semibold text-white">{on ? "✓ " : ""}{p.l}</div>
                  <div className="text-[10px] text-white/45 mt-0.5">{p.blurb}</div>
                </button>
              );
            })}
          </div>
        </div>

        {(form.service_package || form.firm_type) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {form.service_package && PACKAGES.some((p) => p.k === form.service_package) && (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] font-semibold text-white/60 uppercase tracking-wider mb-2">Their account</p>
                <ul className="space-y-1">
                  {ACCOUNT_AREAS.map((a) => {
                    const inc = areaIncluded(a.step, form.active_steps || []);
                    return (
                      <li key={a.label} className={`text-[11px] ${inc ? "text-white/80" : "text-white/30 line-through"}`}>
                        {inc ? "✓" : "–"} {a.label}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {FIRM_TYPES.find((f) => f.k === form.firm_type) && (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] font-semibold text-white/60 uppercase tracking-wider mb-2">{FIRM_TYPES.find((f) => f.k === form.firm_type)!.l} template</p>
                <ul className="space-y-1">
                  {FIRM_TYPES.find((f) => f.k === form.firm_type)!.template.map((t) => (
                    <li key={t} className="text-[11px] text-white/80">• {t}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {(!(form.active_steps || []).length || !form.firm_type) && (
          <p className="text-[11px] text-amber-300/80">Pick the firm type and package to continue.</p>
        )}
      </div>

      <div className={sectionCls} style={sectionStyle}>
        <p className="text-[10px] font-semibold text-white/40 uppercase tracking-wider flex items-center gap-1.5">
          <Target className="h-3 w-3" /> Business Overview
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className={labelCls}>Business Name *</label><Input value={form.business_name_confirmed} onChange={e => set("business_name_confirmed", e.target.value)} className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}>Legal Business Name</label><Input value={form.legal_business_name} onChange={e => set("legal_business_name", e.target.value)} className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}>Display Name</label><Input value={form.display_name} onChange={e => set("display_name", e.target.value)} className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}>Industry</label><Input value={form.industry} onChange={e => set("industry", e.target.value)} placeholder="e.g. RIA, Wealth Management, Hedge Fund" className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}><Globe className="h-3 w-3 inline mr-1" />Website</label><Input value={form.website_url} onChange={e => set("website_url", e.target.value)} placeholder="https://" className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}><MapPin className="h-3 w-3 inline mr-1" />Primary Location</label><Input value={form.primary_location} onChange={e => set("primary_location", e.target.value)} className={inputCls} disabled={submitting} /></div>
        </div>
      </div>

      <div className={sectionCls} style={sectionStyle}>
        <p className="text-[10px] font-semibold text-white/40 uppercase tracking-wider flex items-center gap-1.5">
          <UserPlus className="h-3 w-3" /> Primary Contact
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className={labelCls}>Owner Full Name *</label><Input value={form.owner_name} onChange={e => set("owner_name", e.target.value)} className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}>Owner Email *</label><div className="relative"><Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/30" /><Input type="email" value={form.owner_email} onChange={e => set("owner_email", e.target.value)} className={`${inputCls} pl-9`} disabled={submitting} /></div></div>
          <div><label className={labelCls}>Owner Phone</label><div className="relative"><Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/30" /><Input value={form.owner_phone} onChange={e => set("owner_phone", e.target.value)} className={`${inputCls} pl-9`} disabled={submitting} /></div></div>
          <div><label className={labelCls}>Secondary Contact Name</label><Input value={form.secondary_contact_name} onChange={e => set("secondary_contact_name", e.target.value)} className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}>Secondary Contact Email</label><Input value={form.secondary_contact_email} onChange={e => set("secondary_contact_email", e.target.value)} className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}>Secondary Contact Phone</label><Input value={form.secondary_contact_phone} onChange={e => set("secondary_contact_phone", e.target.value)} className={inputCls} disabled={submitting} /></div>
        </div>
      </div>

      <div className={sectionCls} style={sectionStyle}>
        <p className="text-[10px] font-semibold text-white/40 uppercase tracking-wider flex items-center gap-1.5">
          <Briefcase className="h-3 w-3" /> Lead Context
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className={labelCls}>Main Service / Product</label><Input value={form.main_service} onChange={e => set("main_service", e.target.value)} className={inputCls} disabled={submitting} /></div>
          <div><label className={labelCls}>Primary Goal</label><Input value={form.primary_goal} onChange={e => set("primary_goal", e.target.value)} placeholder="e.g. More bookings, better reviews" className={inputCls} disabled={submitting} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Growth Challenge</label><Textarea value={form.growth_challenge} onChange={e => set("growth_challenge", e.target.value)} placeholder="What's holding them back?" className={`${inputCls} min-h-[50px]`} disabled={submitting} /></div>
        </div>
        <div><label className={labelCls}>Internal Sales Notes</label><Textarea value={form.sales_notes} onChange={e => set("sales_notes", e.target.value)} className={`${inputCls} min-h-[50px]`} disabled={submitting} /></div>
      </div>
    </div>
  );
}
