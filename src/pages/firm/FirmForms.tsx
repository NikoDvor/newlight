import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, RotateCcw, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useFirm } from "./firmCtx";
import { PageHeader, card, db, inputCls, NotReady } from "./firmUi";
import { FormFieldsEditor } from "@/components/firm/FormFieldsEditor";
import { FORM_KINDS, formTemplate, formSlug, SOA_KIND, SOA_TEMPLATE, type AnyFormKind, type FormKind, type FormField } from "@/lib/firmForms";

interface FormRow { id: string; kind: AnyFormKind; title: string; intro: string | null; slug: string; fields: FormField[]; active: boolean }
interface Sub { id: string; form_id: string; contact_name: string | null; email: string | null; phone: string | null; answers: Record<string, { q: string; a: any }>; created_at: string }

export default function FirmForms() {
  const { firm } = useFirm();
  const { user } = useWorkspace();
  const [kind, setKind] = useState<AnyFormKind>("booking");
  const [rows, setRows] = useState<FormRow[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [draft, setDraft] = useState<{ title: string; intro: string; fields: FormField[] } | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await db.from("firm_forms").select("*").eq("client_id", firm.id);
    if (error && /does not exist|schema cache/i.test(error.message)) return setMissing(true);
    setRows(data || []);
    const s = await db.from("firm_form_submissions").select("*").eq("client_id", firm.id).order("created_at", { ascending: false }).limit(50);
    setSubs(s.data || []);
  }, [firm.id]);
  useEffect(() => { load(); }, [load]);

  const row = rows?.find((r) => r.kind === kind);
  useEffect(() => {
    if (rows === null) return;
    const t = row || (kind === "soa" ? SOA_TEMPLATE : formTemplate(firm.firm_type, kind as FormKind));
    setDraft({ title: t.title, intro: t.intro || "", fields: t.fields });
  }, [rows, row, kind, firm.firm_type]);

  if (missing) return <><PageHeader title="Forms" /><NotReady /></>;

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const payload = { client_id: firm.id, kind, title: draft.title, intro: draft.intro || null, fields: draft.fields, updated_by: user?.id, updated_at: new Date().toISOString() };
    const { error } = row
      ? await db.from("firm_forms").update(payload).eq("id", row.id)
      : await db.from("firm_forms").insert({ ...payload, slug: formSlug(firm.business_name, kind as FormKind) });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(row ? "Saved" : "Saved and published"); load();
  };
  const link = row ? `${window.location.origin}/f/${row.slug}` : "";
  const mine = subs.filter((s) => s.form_id === row?.id);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Forms" sub="Your booking, discovery and onboarding forms. Each has its own link to share." />
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        {[...FORM_KINDS, ...(firm.firm_type === "insurance" || firm.firm_type === "hybrid" ? [SOA_KIND] : [])].map((k) => {
          const live = rows?.find((r) => r.kind === k.k);
          return (
            <button key={k.k} onClick={() => setKind(k.k)} className={`text-left rounded-xl border p-3 ${kind === k.k ? "border-[hsl(211,96%,60%)] bg-[hsla(211,96%,60%,.12)]" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"}`}>
              <div className="flex items-center justify-between"><p className="text-sm font-semibold text-white">{k.l}</p>
                <span className={`text-[10px] rounded-full px-2 py-0.5 ${live ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/45"}`}>{live ? "Live" : "Not published"}</span></div>
              <p className="text-[11px] text-white/45 mt-1">{k.hint}</p>
            </button>
          );
        })}
      </div>
      {row && (
        <div className={`${card} p-3 mb-4 flex flex-wrap items-center gap-2`}>
          <Input readOnly value={link} className={`flex-1 text-xs ${inputCls}`} />
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => { navigator.clipboard.writeText(link); toast.success("Link copied"); }}><Copy className="h-3.5 w-3.5 mr-1" /> Copy</Button>
          <Button size="sm" variant="outline" className="border-white/15 bg-transparent text-white" onClick={() => window.open(link, "_blank", "noopener")}><ExternalLink className="h-3.5 w-3.5 mr-1" /> Open</Button>
        </div>
      )}
      {draft && (
        <div className={`${card} p-5`}>
          <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={`text-base font-semibold ${inputCls}`} />
          <textarea value={draft.intro} onChange={(e) => setDraft({ ...draft, intro: e.target.value })} rows={2} className={`mt-2 w-full rounded-md border px-3 py-2 text-sm ${inputCls}`} placeholder="Intro text" />
          <p className="mt-3 mb-2 text-[11px] text-white/45">Name, email and phone are always asked first.</p>
          <FormFieldsEditor fields={draft.fields} onChange={(fields) => setDraft({ ...draft, fields })} />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={save} disabled={saving} className="bg-[hsl(211,96%,55%)]">{saving ? "Saving…" : row ? "Save" : "Save and publish"}</Button>
            <Button variant="ghost" className="text-white/50" onClick={() => { const t = kind === "soa" ? SOA_TEMPLATE : formTemplate(firm.firm_type, kind); setDraft({ title: t.title, intro: t.intro, fields: t.fields }); }}><RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset to template</Button>
          </div>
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
