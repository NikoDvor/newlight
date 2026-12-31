import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, RotateCcw, Inbox, Eye, Pencil, Lock, MessageSquarePlus } from "lucide-react";
import { getAccountScope } from "@/lib/accountScope";
import { firmBookingLink } from "@/lib/bookingLinks";
import { openRequestChange } from "@/components/support/SupportButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./firmCtx";
import { PageHeader, card, db, inputCls, NotReady } from "./firmUi";
import { FormFieldsEditor, FormRenderer } from "@/components/firm/FormFieldsEditor";
import { RecruiterPaperwork } from "@/components/firm/RecruiterPaperwork";
import { FormsWizard } from "@/components/firm/FormsWizard";
import { anyFormTemplate, formKindsFor, formSlug, SOA_KIND, type AnyFormKind, type FormField } from "@/lib/firmForms";

interface FormRow { id: string; kind: AnyFormKind; title: string; intro: string | null; slug: string; fields: FormField[]; active: boolean }
interface Sub { id: string; form_id: string; contact_name: string | null; email: string | null; phone: string | null; answers: Record<string, { q: string; a: any }>; created_at: string }

export default function FirmForms() {
  const { firm } = useFirm();
  const { user, isAdmin } = useWorkspace();
  // Dec 30 2026 (Niko): firms can't edit their forms (renaming a question can quietly stop auto-fill and carry-over).
  // Only NewLight edits them — an admin, or staff managing the account. Firm people see the preview and send
  // "Request a change" instead.
  const canEdit = isAdmin || !!getAccountScope()?.asUserId;
  const [kind, setKind] = useState<AnyFormKind>("booking");
  const [rows, setRows] = useState<FormRow[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [draft, setDraft] = useState<{ title: string; intro: string; fields: FormField[] } | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [saving, setSaving] = useState(false);
  const [previewPick, setPreview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [meetSlug, setMeetSlug] = useState<string | null>(null);
  const kinds = formKindsFor(firm.firm_type);
  const preview = previewPick || !canEdit;

  const load = useCallback(async () => {
    const { data, error } = await db.from("firm_forms").select("*").eq("client_id", firm.id);
    if (error && /does not exist|schema cache/i.test(error.message)) return setMissing(true);
    setRows(data || []);
    const s = await db.from("firm_form_submissions").select("*").eq("client_id", firm.id).order("created_at", { ascending: false }).limit(50);
    setSubs(s.data || []);
    const c = await db.from("firm_bdr_calendars").select("booking_slug, booking_active, created_at").eq("client_id", firm.id).eq("booking_active", true).order("created_at").limit(1);
    setMeetSlug(c.data?.[0]?.booking_slug || null);
  }, [firm.id]);
  useEffect(() => { load(); }, [load]);

  const row = rows?.find((r) => r.kind === kind);
  useEffect(() => {
    if (rows === null) return;
    const t = row || anyFormTemplate(firm.firm_type, kind);
    setDraft({ title: t.title, intro: t.intro || "", fields: t.fields });
    setDirty(false);
  }, [rows, row, kind, firm.firm_type]);
  const edit = (d: { title: string; intro: string; fields: FormField[] }) => { setDraft(d); setDirty(true); };

  if (missing) return <><PageHeader title="Forms" /><NotReady /></>;

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const payload = { client_id: firm.id, kind, title: draft.title, intro: draft.intro || null, fields: draft.fields, updated_by: user?.id, updated_at: new Date().toISOString() };
    const { error } = row
      ? await db.from("firm_forms").update(payload).eq("id", row.id)
      : await db.from("firm_forms").insert({ ...payload, slug: formSlug(firm.business_name, kind) });
    setSaving(false);
    if (error) return toast.error(error.message);
    setDirty(false); toast.success(row ? "Saved" : "Saved and published"); load();
  };
  const link = row ? `${window.location.origin}/f/${row.slug}` : "";
  const mine = subs.filter((s) => s.form_id === row?.id);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Forms & Booking" sub="The forms you and your team fill out with each person. They're also in the Forms menu on your calendar and Dialer. Forms people fill out on your landing pages and funnels live in Growth." />
      <FormsWizard firmType={firm.firm_type} />
      {firm.firm_type === "recruiter" && (
        <p className="mb-3 text-xs text-white/55">One booking link for everyone. <b className="text-white/80">Hiring firms:</b> intro call → Job intake → fee agreement + first payment → New client setup. <b className="text-white/80">Advisors:</b> intro call → Advisor intake → OK to share profile. Answers carry forward from one form to the next.</p>
      )}
      {(() => {
        const all = [...kinds, ...(firm.firm_type === "insurance" || firm.firm_type === "hybrid" ? [{ ...SOA_KIND, when: "Fill it from the prospect before the sales meeting.", side: undefined }] : [])];
        const groups = firm.firm_type === "recruiter"
          ? [{ t: "Both", list: all.filter((k) => !k.side) }, { t: "Hiring firms", list: all.filter((k) => k.side === "firm") }, { t: "Advisors", list: all.filter((k) => k.side === "candidate") }]
          : [{ t: "", list: all }];
        return groups.map((g) => (
      <div key={g.t} className="mb-3">
        {g.t && <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">{g.t}</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        {g.list.map((k) => {
          const live = rows?.find((r) => r.kind === k.k);
          return (
            <button key={k.k} onClick={() => { if (dirty && !window.confirm("You have changes that aren't saved. Leave this form?")) return; setKind(k.k); setPreview(false); }} className={`text-left rounded-xl border p-3 ${kind === k.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.12)]" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"}`}>
              <div className="flex items-center justify-between"><p className="text-sm font-semibold text-white">{k.l}</p>
                <span className={`text-[10px] rounded-full px-2 py-0.5 ${live ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/45"}`}>{live ? "Live" : "Not published"}</span></div>
              <p className="text-[11px] text-white/45 mt-1">{k.hint}</p>
              {(k as { moves?: string }).moves && <p className="text-[11px] text-sky-200/80 mt-1">{(k as { moves?: string }).moves}</p>}
            </button>
          );
        })}
      </div>
      </div>
        ));
      })()}
      {(() => { const k = [...kinds, { ...SOA_KIND, when: "" }].find((x) => x.k === kind) as { when?: string } | undefined; return k?.when ? <p className="mb-3 text-[11px] text-white/50">Where it shows: {k.when}</p> : null; })()}
      {meetSlug && (
        <div className={`${card} p-3 mb-2 flex flex-wrap items-center gap-2`}>
          <span className="text-[11px] text-white/55 w-full">Your booking page (they pick a time and answer these questions)</span>
          <Input readOnly value={firmBookingLink(window.location.origin, meetSlug)} className={`flex-1 text-xs ${inputCls}`} />
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => { navigator.clipboard.writeText(firmBookingLink(window.location.origin, meetSlug)); toast.success("Link copied"); }}><Copy className="h-3.5 w-3.5 mr-1" /> Copy</Button>
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => window.open(`/meet/${meetSlug}`, "_blank", "noopener")}><ExternalLink className="h-3.5 w-3.5 mr-1" /> Open</Button>
        </div>
      )}
      {meetSlug && (
        <div className={`${card} p-3 mb-2 flex flex-wrap items-center gap-2`}>
          <span className="text-[11px] text-white/55 w-full">Regular meeting link (first and last name, phone, email, notes, then a time — reserves your calendar; not added to your leads)</span>
          <Input readOnly value={firmBookingLink(window.location.origin, meetSlug, "meeting")} className={`flex-1 text-xs ${inputCls}`} />
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => { navigator.clipboard.writeText(firmBookingLink(window.location.origin, meetSlug, "meeting")); toast.success("Link copied"); }}><Copy className="h-3.5 w-3.5 mr-1" /> Copy</Button>
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => window.open(`/meet/${meetSlug}?kind=meeting`, "_blank", "noopener")}><ExternalLink className="h-3.5 w-3.5 mr-1" /> Open</Button>
        </div>
      )}
      {row && kind === "booking" && (
        <div className={`${card} p-3 mb-4 flex flex-wrap items-center gap-2`}>
          <span className="text-[11px] text-white/55 w-full">Request link (no time picking: they ask for a call and it lands in your Dialer)</span>
          <Input readOnly value={link} className={`flex-1 text-xs ${inputCls}`} />
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => { navigator.clipboard.writeText(link); toast.success("Link copied"); }}><Copy className="h-3.5 w-3.5 mr-1" /> Copy</Button>
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => window.open(link, "_blank", "noopener")}><ExternalLink className="h-3.5 w-3.5 mr-1" /> Open</Button>
        </div>
      )}
      {firm.firm_type === "recruiter" && kind === "onboarding" && (
        <div className={`${card} p-4 mb-3`}>
          <p className="text-sm font-semibold text-white">Your agreements and payment</p>
          <p className="mb-3 text-[11px] text-white/55">A hiring firm is won once the fee agreement is signed and the first payment arrives. Keep your templates and wire instructions here, then attach the signed copy and the wire confirmation on the deal (Step &amp; records).</p>
          <RecruiterPaperwork clientId={firm.id} editable />
        </div>
      )}
      {draft && (
        <div className={`${card} p-5`}>
          {!canEdit && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2">
              <Lock className="h-4 w-4 text-white/50" />
              <span className="flex-1 text-xs text-white/70">Your marketing team edits your forms, so the questions keep filling in from your leads. Want a question changed, removed or added?</span>
              <Button size="sm" className="bg-[hsl(211,96%,55%)]" onClick={() => openRequestChange({ area: `Forms → ${draft.title}`, type: "change" })}><MessageSquarePlus className="h-3.5 w-3.5 mr-1" /> Request a change</Button>
            </div>
          )}
          {canEdit && <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-white/10 p-0.5">
              <button onClick={() => setPreview(false)} className={`flex items-center gap-1 rounded-md px-3 py-1 text-xs ${!preview ? "bg-white/15 text-white" : "text-white/55"}`}><Pencil className="h-3 w-3" /> Edit</button>
              <button onClick={() => setPreview(true)} className={`flex items-center gap-1 rounded-md px-3 py-1 text-xs ${preview ? "bg-white/15 text-white" : "text-white/55"}`}><Eye className="h-3 w-3" /> Preview</button>
            </div>
            <span className="text-[11px] text-white/45">{preview ? "What the other person sees." : "Name, email and phone are always asked first, so you don't need to add them."}</span>
          </div>}
          {preview ? (
            <div data-no-backing style={{ textShadow: "none" }}><div className="rounded-xl bg-white p-5 text-slate-900">
              <p className="text-lg font-bold">{draft.title}</p>
              {draft.intro && <p className="mt-1 text-sm text-slate-600">{draft.intro}</p>}
              <div className="mt-4"><FormRenderer fields={draft.fields} answers={{}} onAnswer={() => {}} disabled /></div>
            </div></div>
          ) : (
            <>
              <label className="block text-[11px] text-white/55">Form title
                <Input value={draft.title} onChange={(e) => edit({ ...draft, title: e.target.value })} className={`mt-1 text-base font-semibold ${inputCls}`} />
              </label>
              <label className="mt-2 block text-[11px] text-white/55">Short intro at the top
                <textarea value={draft.intro} onChange={(e) => edit({ ...draft, intro: e.target.value })} rows={2} className={`mt-1 w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} placeholder="Intro text" />
              </label>
              <p className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/50">Questions</p>
              <FormFieldsEditor fields={draft.fields} twoPath={firm.firm_type === "recruiter" && kind === "booking"} onChange={(fields) => edit({ ...draft, fields })} />
            </>
          )}
          {canEdit && <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-[hsla(218,42%,9%,.95)] py-2">
            <Button onClick={save} disabled={saving || (!dirty && !!row)} className="bg-[hsl(211,96%,55%)]">{saving ? "Saving…" : row ? "Save" : "Save and publish"}</Button>
            <span className={`text-[11px] ${dirty ? "text-amber-200" : "text-white/40"}`}>{dirty ? "Changes not saved yet" : row ? "All changes saved" : "Not published yet"}</span>
            <Button variant="ghost" className="ml-auto text-white/50" onClick={() => { if (!window.confirm("Go back to the original questions? Your edits on this form are replaced (until you Save, nothing changes).")) return; const t = anyFormTemplate(firm.firm_type, kind); edit({ title: t.title, intro: t.intro, fields: t.fields }); }}><RotateCcw className="h-3.5 w-3.5 mr-1" /> Start over from the template</Button>
          </div>}
        </div>
      )}
      <div className={`${card} p-5 mt-4`}>
        <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-3 flex items-center gap-2"><Inbox className="h-3.5 w-3.5" /> Responses</p>
        {mine.length === 0 ? <p className="text-sm text-white/45">No responses yet.</p> : (
          <div className="space-y-2">
            {mine.map((s) => (
              <details key={s.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                <summary className="cursor-pointer text-sm text-white">{s.contact_name} <span className="text-white/40 text-xs">· {s.email || s.phone} · {s.created_at.slice(0, 10)}</span></summary>
                <dl className="mt-2 space-y-1">
                  {Object.values(s.answers || {}).map((x, i) => <div key={i} className="text-xs"><dt className="text-white/45">{x.q}</dt><dd className="text-white/85">{Array.isArray(x.a) ? x.a.join(", ") : String(x.a)}</dd></div>)}
                </dl>
              </details>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
