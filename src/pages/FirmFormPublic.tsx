import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { FormRenderer } from "@/components/firm/FormFieldsEditor";
import { missingRequired, type FormField } from "@/lib/firmForms";

// Public firm form (booking / discovery / onboarding) at /f/:slug. No texts or emails are sent yet.
export default function FirmFormPublic() {
  const { slug } = useParams();
  const [form, setForm] = useState<{ kind: string; title: string; intro: string | null; fields: FormField[]; firm: string } | null | undefined>(undefined);
  const [who, setWho] = useState({ name: "", email: "", phone: "" });
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    (supabase as any).rpc("firm_form_public", { p_slug: slug }).then(({ data }: any) => setForm(data || null));
  }, [slug]);
  // Dec 28 2026 (scan): the tab said "NewLight Command Center" on a firm's public form; show the firm's name.
  useEffect(() => { if (form?.firm) document.title = [form.title, form.firm].filter(Boolean).join(" · "); }, [form?.firm, form?.title]);

  const submit = async () => {
    if (!form) return;
    const missing = missingRequired(form.fields, answers);
    if (!who.name.trim() || (!who.email.trim() && !who.phone.trim())) return setErr("Please add your name and an email or phone number.");
    if (missing.length) return setErr(`Please answer: ${missing.slice(0, 3).join("; ")}${missing.length > 3 ? "…" : ""}`);
    setBusy(true); setErr("");
    const labeled = Object.fromEntries(form.fields.filter((f) => f.type !== "heading" && answers[f.id] != null).map((f) => [f.id, { q: f.label, a: answers[f.id] }]));
    const { error } = await (supabase as any).rpc("firm_form_submit", { p_slug: slug, p_name: who.name, p_email: who.email, p_phone: who.phone, p_answers: labeled });
    setBusy(false);
    if (error) return setErr(error.message);
    setDone(true);
  };

  const base = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400";
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-xl rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
        {form === undefined && <p className="text-sm text-slate-500">Loading…</p>}
        {form === null && <p className="text-sm text-slate-600">This form isn't available.</p>}
        {form && done && (
          <div className="py-8 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <p className="mt-3 text-lg font-semibold text-slate-900">Thank you!</p>
            <p className="text-sm text-slate-600 mt-1">{form.kind === "booking" ? `${form.firm} will reach out shortly to set up a time.` : `${form.firm} has your answers.`}</p>
          </div>
        )}
        {form && !done && (
          <>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-600">{form.firm}</p>
            <h1 className="mt-1 text-xl font-bold text-slate-900">{form.title}</h1>
            {form.intro && <p className="mt-2 text-sm text-slate-600">{form.intro}</p>}
            <div className="mt-6 space-y-4">
              <label className="block"><span className="block text-sm font-medium text-slate-700 mb-1">Your name <span className="text-red-500">*</span></span><input className={base} value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} /></label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block"><span className="block text-sm font-medium text-slate-700 mb-1">Email</span><input type="email" className={base} value={who.email} onChange={(e) => setWho({ ...who, email: e.target.value })} /></label>
                <label className="block"><span className="block text-sm font-medium text-slate-700 mb-1">Phone</span><input type="tel" className={base} value={who.phone} onChange={(e) => setWho({ ...who, phone: e.target.value })} /></label>
              </div>
              <FormRenderer fields={form.fields} answers={answers} onAnswer={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))} disabled={busy} />
            </div>
            {err && <p className="mt-4 text-sm text-red-600">{err}</p>}
            <button onClick={submit} disabled={busy} className="mt-6 w-full rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60">{busy ? "Sending…" : form.kind === "booking" ? "Request my meeting" : "Submit"}</button>
            <p className="mt-3 text-center text-[11px] text-slate-400">Please don't include Social Security or full account numbers.</p>
          </>
        )}
      </div>
    </div>
  );
}
