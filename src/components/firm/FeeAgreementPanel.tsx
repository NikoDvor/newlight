// Fee agreement e-signing + wire tracking (Dec 31 2026, Niko · migration 0136): send the firm's agreement for signature,
// see when it's opened and signed, mark the wire received. Signing ticks "agreement signed" and files the agreement in
// Documents; the wire ticks "payment received". The link goes out from the firm's own email / texts (the app sends
// nothing). Used in Step & records (one lead) and in Documents (every client). Rules: src/lib/firmSign.ts.
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Copy, FileSignature, Mail, MessageSquare, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { PAPERWORK } from "@/components/firm/RecruiterPaperwork";
import {
  fmtDay, money, newSignToken, parseAmount, sendProblems, sha256Hex, signEmail, signLink, signStatusLabel, signText, type SignRequest,
} from "@/lib/firmSign";

const db = supabase as any;
const LINK_DAYS = 60;
const TONE: Record<string, string> = { slate: "text-white/55", sky: "text-sky-300", amber: "text-amber-300", emerald: "text-emerald-300", rose: "text-rose-300" };
interface Tpl { id: string; title: string; storage_path: string }

export function FeeAgreementPanel({ leadId, lead, dark = true }: { leadId?: string | null; lead?: { name?: string | null; email?: string | null; firm?: string | null } | null; dark?: boolean }) {
  const scope = getAccountScope();
  const clientId = scope?.clientId || "";
  const firmName = (scope?.name || "").replace(/\s*[·(].*$/, "");
  const [rows, setRows] = useState<(SignRequest & { firm?: string | null })[]>([]);
  const [tpls, setTpls] = useState<Tpl[]>([]);
  const [sending, setSending] = useState(false);
  const [d, setD] = useState({ title: "Fee agreement", docPath: null as string | null, docName: "", signerName: lead?.name || "", signerEmail: lead?.email || "", amount: "", due: "", wire: true });
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState<{ id: string; link: string } | null>(null);
  const [paying, setPaying] = useState<{ id: string; amount: string; on: string; note: string; file: File | null } | null>(null);
  const [cert, setCert] = useState<SignRequest | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const muted = dark ? "text-white/55" : "text-muted-foreground";
  const box = dark ? "rounded-xl border border-white/10 bg-white/[0.03] p-3" : "rounded-md border p-3";
  const inp = dark ? "w-full rounded-md border border-white/10 bg-black/20 px-2 py-1.5 text-[12px] text-white placeholder:text-white/30" : "w-full rounded-md border bg-transparent px-2 py-1.5 text-[12px]";

  const load = useCallback(async () => {
    if (!clientId) return;
    let q = db.from("firm_sign_requests").select("id, lead_id, title, doc_name, doc_path, amount_due, due_on, signer_name, signer_email, status, viewed_at, signed_at, signed_name, paid_at, paid_amount, paid_note, created_at").eq("client_id", clientId).order("created_at", { ascending: false }).limit(200);
    if (leadId) q = q.eq("lead_id", leadId);
    const [{ data }, { data: t }, { data: u }] = await Promise.all([
      q,
      db.from("firm_vault_items").select("id, title, storage_path").eq("client_id", clientId).in("title", PAPERWORK.map((p) => p.title)).order("created_at", { ascending: false }),
      supabase.auth.getUser(),
    ]);
    setRows((data || []) as SignRequest[]);
    setTpls((t || []) as Tpl[]);
    setMe((u.user?.user_metadata as any)?.full_name || null);
  }, [clientId, leadId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setD((x) => ({ ...x, signerName: x.signerName || lead?.name || "", signerEmail: x.signerEmail || lead?.email || "" })); }, [lead?.name, lead?.email]);

  const agreements = tpls.filter((t) => !/wire/i.test(t.title));
  const wireSheet = tpls.find((t) => /wire/i.test(t.title)) || null;
  const signedUrl = async (path: string) => (await db.storage.from("firm-vault").createSignedUrl(path, LINK_DAYS * 86400)).data?.signedUrl || null;

  const upload = async (f: File) => {
    const path = `${clientId}/agreements/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
    const up = await db.storage.from("firm-vault").upload(path, f);
    if (up.error) return toast.error(up.error.message);
    setD((x) => ({ ...x, docPath: path, docName: f.name }));
    toast.success("Uploaded. This client signs this file.");
  };
  const create = async () => {
    const p = sendProblems(d);
    if (p.length) return toast.error(p[0]);
    setBusy(true);
    try {
      const token = newSignToken();
      const [hash, docUrl, wireUrl] = await Promise.all([sha256Hex(token), signedUrl(d.docPath!), d.wire && wireSheet ? signedUrl(wireSheet.storage_path) : Promise.resolve(null)]);
      if (!docUrl) throw new Error("Couldn't open the agreement file");
      const { data, error } = await db.from("firm_sign_requests").insert({
        client_id: clientId, lead_id: leadId || null, title: d.title.trim(), doc_path: d.docPath, doc_name: d.docName || null, doc_url: docUrl, wire_url: wireUrl,
        amount_due: parseAmount(d.amount), due_on: d.due || null, signer_name: d.signerName.trim(), signer_email: d.signerEmail.trim() || null, token_hash: hash,
      }).select("id").single();
      if (error) throw error;
      setFresh({ id: data.id, link: signLink(window.location.origin, token) });
      setSending(false);
      toast.success("Ready to send. Email or text the link from your own phone or mail.");
      load();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };
  const newLink = async (r: SignRequest) => {
    const token = newSignToken();
    const [hash, docUrl] = await Promise.all([sha256Hex(token), r.doc_path ? signedUrl(r.doc_path) : Promise.resolve(null)]);
    const patch: Record<string, unknown> = { token_hash: hash };
    if (docUrl) patch.doc_url = docUrl;
    if (wireSheet) patch.wire_url = await signedUrl(wireSheet.storage_path);
    const { error } = await db.from("firm_sign_requests").update(patch).eq("id", r.id);
    if (error) return toast.error(error.message);
    setFresh({ id: r.id, link: signLink(window.location.origin, token) });
    toast.success("New link made. The old one no longer works.");
  };
  const voidIt = async (r: SignRequest) => {
    const { error } = await db.from("firm_sign_requests").update({ status: "void" }).eq("id", r.id);
    if (error) return toast.error(error.message);
    toast.success("Voided. The link no longer works."); load();
  };
  const markPaid = async () => {
    if (!paying) return;
    const amount = parseAmount(paying.amount);
    if (!amount) return toast.error("Enter the amount received");
    setBusy(true);
    let receipt: string | null = null;
    if (paying.file) {
      const path = `${clientId}/receipts/${Date.now()}-${paying.file.name.replace(/[^\w.-]+/g, "_")}`;
      const up = await db.storage.from("firm-vault").upload(path, paying.file);
      if (up.error) { setBusy(false); return toast.error(up.error.message); }
      receipt = path;
    }
    const { error } = await db.rpc("firm_sign_mark_paid", { p_id: paying.id, p_amount: amount, p_paid_on: paying.on || null, p_note: paying.note || null, p_receipt_path: receipt });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Wire received. Payment is ticked on the lead."); setPaying(null); load();
  };
  const openCert = async (r: SignRequest) => {
    const { data } = await db.from("firm_sign_requests").select("*").eq("id", r.id).maybeSingle();
    setCert(data || r);
  };
  const openDoc = async (path: string | null) => { if (!path) return; const u = await signedUrl(path); if (u) window.open(u, "_blank", "noopener"); };
  const freshRow = fresh ? rows.find((r) => r.id === fresh.id) : null;

  if (!clientId) return null;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className={`inline-flex items-center gap-1.5 text-xs font-semibold ${dark ? "text-white" : ""}`}><FileSignature className="h-3.5 w-3.5" />Fee agreement & payment</p>
        {!sending && <button type="button" onClick={() => { setSending(true); setFresh(null); }} className="inline-flex items-center gap-1 rounded-md bg-[hsl(211,96%,56%)] px-2 py-1 text-[11px] font-semibold text-white"><Plus className="h-3 w-3" />Send for e-signature</button>}
      </div>
      <p className={`text-[11px] ${muted}`}>The client signs online. Signing ticks "Fee agreement signed" and files it in Documents; mark the wire when it lands to tick "Payment received".</p>

      {sending && (
        <div className={`${box} space-y-2`}>
          <label className={`block text-[11px] ${muted}`}>Agreement name<input className={inp} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></label>
          <div className={`text-[11px] ${muted}`}>
            <p>Document they sign</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {agreements.map((t) => (
                <button key={t.id} type="button" onClick={() => setD({ ...d, docPath: t.storage_path, docName: t.title, title: d.title === "Fee agreement" ? t.title.replace(/^Fee agreement template · /, "Fee agreement · ") : d.title })}
                  className={`rounded-md border px-2 py-1 ${d.docPath === t.storage_path ? "border-sky-400 bg-sky-400/15 text-sky-200" : dark ? "border-white/15 text-white/75" : ""}`}>{t.title.replace(/^Fee agreement template · /, "Your template · ")}</button>
              ))}
              <label className={`cursor-pointer rounded-md border px-2 py-1 ${dark ? "border-white/15 text-white/75" : ""}`}>Upload this client's agreement
                <input type="file" className="hidden" accept=".pdf,.doc,.docx" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.currentTarget.value = ""; }} />
              </label>
            </div>
            {d.docPath && <p className="mt-1">Picked: {d.docName || "file"} · <button type="button" className="underline" onClick={() => openDoc(d.docPath)}>preview</button></p>}
            {!agreements.length && <p className="mt-1">No templates yet: upload this client's filled-in agreement (PDF is best), or add your templates in Forms & Booking → New client setup.</p>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={`block text-[11px] ${muted}`}>Who signs<input className={inp} value={d.signerName} onChange={(e) => setD({ ...d, signerName: e.target.value })} placeholder="Full name" /></label>
            <label className={`block text-[11px] ${muted}`}>Their email (for your email)<input className={inp} value={d.signerEmail} onChange={(e) => setD({ ...d, signerEmail: e.target.value })} placeholder="name@firm.com" /></label>
            <label className={`block text-[11px] ${muted}`}>First payment due (optional)<input className={inp} value={d.amount} onChange={(e) => setD({ ...d, amount: e.target.value })} placeholder="$10,000" inputMode="decimal" /></label>
            <label className={`block text-[11px] ${muted}`}>Due by (optional)<input type="date" className={inp} value={d.due} onChange={(e) => setD({ ...d, due: e.target.value })} /></label>
          </div>
          <label className={`flex items-center gap-2 text-[11px] ${muted}`}><input type="checkbox" checked={d.wire && !!wireSheet} disabled={!wireSheet} onChange={(e) => setD({ ...d, wire: e.target.checked })} />
            {wireSheet ? "Show your wire instructions sheet on the signing page" : "No wire instructions sheet uploaded yet (Forms & Booking → New client setup)"}</label>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={create} className="rounded-md bg-white px-3 py-1.5 text-[12px] font-semibold text-[hsl(220,40%,12%)] disabled:opacity-50">{busy ? "Making the link…" : "Make the signing link"}</button>
            <button type="button" onClick={() => setSending(false)} className={`rounded-md border px-3 py-1.5 text-[12px] ${dark ? "border-white/15 text-white/75" : ""}`}>Cancel</button>
          </div>
        </div>
      )}

      {fresh && (
        <div className={`${box} border-emerald-400/30`}>
          <p className="text-[12px] font-semibold text-emerald-300">Signing link ready</p>
          <p className={`mt-1 break-all text-[11px] ${muted}`}>{fresh.link}</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
            <a href={signEmail({ to: freshRow?.signer_email || d.signerEmail, signer: freshRow?.signer_name || d.signerName, firm: firmName, sender: me, title: freshRow?.title || d.title, link: fresh.link, amount: freshRow?.amount_due ?? parseAmount(d.amount), due: freshRow?.due_on || d.due || null })}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1"><Mail className="h-3 w-3" />Email it</a>
            <a href={signText({ firm: firmName, title: freshRow?.title || d.title, link: fresh.link })} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1"><MessageSquare className="h-3 w-3" />Text it</a>
            <button type="button" onClick={() => { navigator.clipboard?.writeText(fresh.link); toast.success("Link copied"); }} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1"><Copy className="h-3 w-3" />Copy</button>
          </div>
          <p className={`mt-1.5 text-[10.5px] ${muted}`}>Save it now: for safety the link is only shown once. You can always make a new one.</p>
        </div>
      )}

      {rows.length === 0 ? <p className={`text-[11px] ${muted}`}>Nothing sent yet.</p> : (
        <ul className="space-y-1.5">
          {rows.map((r) => {
            const st = signStatusLabel(r);
            return (
              <li key={r.id} className={box}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={`text-[12px] font-semibold ${dark ? "text-white" : ""}`}>{r.title}<span className={`font-normal ${muted}`}> · {r.signer_name || "client"}{r.amount_due != null ? ` · ${money(r.amount_due)} due${r.due_on ? ` by ${fmtDay(r.due_on)}` : ""}` : ""}</span></p>
                  <span className={`text-[11px] font-semibold ${TONE[st.tone]}`}>{st.label}</span>
                </div>
                <p className={`mt-0.5 text-[10.5px] ${muted}`}>Sent {new Date(r.created_at).toLocaleDateString()}{r.viewed_at ? ` · opened ${new Date(r.viewed_at).toLocaleDateString()}` : ""}{r.signed_at ? ` · signed ${new Date(r.signed_at).toLocaleString()} by ${r.signed_name}` : ""}{r.paid_at ? ` · wire ${money(r.paid_amount)} on ${new Date(r.paid_at).toLocaleDateString()}${r.paid_note ? ` (${r.paid_note})` : ""}` : ""}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                  {r.signed_at && <button type="button" onClick={() => openCert(r)} className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-0.5"><CheckCircle2 className="h-3 w-3" />Signature record</button>}
                  {r.doc_path && <button type="button" onClick={() => openDoc(r.doc_path)} className="rounded border border-white/15 px-2 py-0.5">Open agreement</button>}
                  {r.signed_at && !r.paid_at && r.status !== "void" && <button type="button" onClick={() => setPaying({ id: r.id, amount: r.amount_due != null ? String(r.amount_due) : "", on: new Date().toISOString().slice(0, 10), note: "", file: null })} className="rounded border border-emerald-400/30 px-2 py-0.5 text-emerald-300">Wire received</button>}
                  {!r.signed_at && r.status !== "void" && <button type="button" onClick={() => newLink(r)} className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-0.5"><RefreshCw className="h-3 w-3" />New link</button>}
                  {!r.signed_at && r.status !== "void" && <button type="button" onClick={() => voidIt(r)} className="rounded border border-white/15 px-2 py-0.5">Void</button>}
                </div>
                {paying?.id === r.id && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <label className={`block text-[11px] ${muted}`}>Amount received<input className={inp} value={paying.amount} onChange={(e) => setPaying({ ...paying, amount: e.target.value })} inputMode="decimal" /></label>
                    <label className={`block text-[11px] ${muted}`}>Date it landed<input type="date" className={inp} value={paying.on} onChange={(e) => setPaying({ ...paying, on: e.target.value })} /></label>
                    <label className={`block text-[11px] ${muted} sm:col-span-2`}>Note (needed if the amount is different)<input className={inp} value={paying.note} onChange={(e) => setPaying({ ...paying, note: e.target.value })} /></label>
                    <label className={`block text-[11px] ${muted} sm:col-span-2`}>Bank confirmation (optional, filed in Documents)<input type="file" className="mt-1 block text-[11px]" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => setPaying({ ...paying, file: e.target.files?.[0] || null })} /></label>
                    <div className="flex gap-2 sm:col-span-2">
                      <button type="button" disabled={busy} onClick={markPaid} className="rounded-md bg-white px-3 py-1.5 text-[12px] font-semibold text-[hsl(220,40%,12%)] disabled:opacity-50">{busy ? "Saving…" : "Save wire"}</button>
                      <button type="button" onClick={() => setPaying(null)} className={`rounded-md border px-3 py-1.5 text-[12px] ${dark ? "border-white/15 text-white/75" : ""}`}>Cancel</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {cert && createPortal(
        <div data-no-backing className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4" onClick={() => setCert(null)}>
          <div className="max-h-[90vh] w-full max-w-md overflow-auto rounded-xl bg-white p-5 text-[13px] text-slate-800" onClick={(e) => e.stopPropagation()}>
            <p className="text-base font-bold text-slate-900">Signature record</p>
            <p className="mt-1 text-slate-500">{firmName} · {cert.title}</p>
            <dl className="mt-3 space-y-1.5 text-slate-800">
              <div><dt className="text-[11px] uppercase text-slate-400">Signed by</dt><dd>{cert.signed_name}</dd></div>
              <div><dt className="text-[11px] uppercase text-slate-400">Signed at</dt><dd>{cert.signed_at ? new Date(cert.signed_at).toLocaleString() : ""}</dd></div>
              <div><dt className="text-[11px] uppercase text-slate-400">Opened</dt><dd>{cert.viewed_at ? new Date(cert.viewed_at).toLocaleString() : ""}</dd></div>
              <div><dt className="text-[11px] uppercase text-slate-400">Document</dt><dd>{cert.doc_name || cert.title} <button type="button" className="text-sky-600 underline" onClick={() => openDoc(cert.doc_path)}>open</button></dd></div>
              <div><dt className="text-[11px] uppercase text-slate-400">Agreed to</dt><dd>"I have read this agreement and agree to sign it electronically."</dd></div>
            </dl>
            {cert.signature && <img src={cert.signature} alt="Signature" className="mt-3 max-h-32 rounded border bg-white" />}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => window.print()} className="rounded-md border px-3 py-1.5 text-[12px]">Print</button>
              <button type="button" onClick={() => setCert(null)} className="rounded-md bg-slate-900 px-3 py-1.5 text-[12px] font-semibold text-white">Close</button>
            </div>
          </div>
        </div>, document.body)}
    </div>
  );
}
