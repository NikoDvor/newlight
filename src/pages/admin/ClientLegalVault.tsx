import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, FileSignature, Loader2, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { ExampleRows } from "@/components/ui/ExampleRows";

/**
 * Legal Vault (Dec 18 2026, Niko): every document a CLIENT signed (service agreements from Pay & Sign and any other
 * envelope sent to a client), with who signed, when, from where, and the exact terms version. NewLight's own company
 * papers, rep agreements and payouts are in Company Records (/admin/company-records), not here.
 */
const db = supabase as any;
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");
const TYPE: Record<string, string> = { service_agreement: "Service agreement" };
type Env = { id: string; envelope_type: string; title: string; status: string; related_type: string | null; related_id: string | null; recipient_name: string | null; recipient_email: string | null;
  created_at: string; sent_at: string | null; completed_at: string | null; provisioned_client_id: string | null; client_id: string | null; terms_version: string | null; terms_sha256: string | null };

export default function ClientLegalVault() {
  const { isAdmin } = useWorkspace();
  const [envs, setEnvs] = useState<Env[] | null>(null);
  const [sigs, setSigs] = useState<Record<string, any[]>>({});
  const [deals, setDeals] = useState<Record<string, { name: string; client: string | null }>>({});
  const [clients, setClients] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"signed" | "waiting" | "all">("all");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await db.from("document_envelopes").select("*").order("created_at", { ascending: false }).limit(2000);
      if (error) { toast.error(error.message); setEnvs([]); return; }
      const list = (data || []) as Env[];
      const ids = list.map((e) => e.id);
      const dealIds = list.filter((e) => e.related_type === "crm_deal" && e.related_id).map((e) => e.related_id!);
      const [{ data: s }, { data: d }, { data: c }] = await Promise.all([
        ids.length ? db.from("document_envelope_signatures").select("*").in("envelope_id", ids) : Promise.resolve({ data: [] }),
        dealIds.length ? db.from("crm_deals").select("id, deal_name, client_id, provisioned_client_id").in("id", dealIds) : Promise.resolve({ data: [] }),
        db.from("clients").select("id, business_name").limit(2000),
      ]);
      const bySig: Record<string, any[]> = {};
      for (const x of (s || []) as any[]) (bySig[x.envelope_id] ||= []).push(x);
      setSigs(bySig);
      setDeals(Object.fromEntries(((d || []) as any[]).map((x) => [x.id, { name: x.deal_name || "Deal", client: x.provisioned_client_id || x.client_id || null }])));
      setClients(Object.fromEntries(((c || []) as any[]).map((x) => [x.id, x.business_name || "Client"])));
      setEnvs(list);
    })();
  }, []);

  const rows = useMemo(() => (envs || []).map((e) => {
    const deal = e.related_type === "crm_deal" && e.related_id ? deals[e.related_id] : undefined;
    const clientId = e.provisioned_client_id || e.client_id || deal?.client || null;
    const who = clientId ? clients[clientId] : null;
    return { e, deal, clientId, firm: who || deal?.name || e.recipient_name || "Client", signed: e.status === "completed" };
  }).filter((r) => (show === "all" || (show === "signed" ? r.signed : !r.signed))
    && (!q || `${r.firm} ${r.e.title} ${r.e.recipient_name || ""} ${r.e.recipient_email || ""}`.toLowerCase().includes(q.toLowerCase()))), [envs, deals, clients, show, q]);

  const viewPdf = async (dealId: string) => {
    setBusy(dealId);
    const tab = window.open("about:blank", "_blank");
    const { data, error } = await supabase.functions.invoke("get-signed-agreement", { body: { deal_id: dealId } });
    setBusy(null);
    const url = (data as any)?.url;
    if (error || !url) { tab?.close(); return toast.error("No signed copy on file yet"); }
    if (tab) { tab.opener = null; tab.location.href = url; } else window.location.href = url;
  };

  if (!isAdmin) return <p className="p-6 text-white/80">Admins only.</p>;
  const total = envs?.length ?? 0;
  const signed = (envs || []).filter((e) => e.status === "completed").length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><ShieldCheck className="h-6 w-6" /> Legal Vault</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/75">Every document a client signed: who signed, when, from where, and the exact terms version. Signed copies can't be changed. NewLight's own company papers, rep agreements and payouts are in <Link to="/admin/company-records" className="text-sky-300 hover:underline">Company Records</Link>.</p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[["Documents", total], ["Signed", signed], ["Waiting on signature", total - signed]].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-white/50">{l}</p><p className="mt-1 text-2xl font-bold text-white">{envs ? v : "…"}</p></div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative"><Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, document or signer" className="w-64 rounded-lg border border-white/10 bg-white/[0.04] py-1.5 pl-7 pr-2 text-xs text-white outline-none" /></div>
        {([["all", "All"], ["signed", "Signed"], ["waiting", "Waiting on signature"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setShow(k)} className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${show === k ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/55 hover:text-white"}`}>{l}</button>
        ))}
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.03]">
        {envs === null ? <div className="grid place-items-center py-12"><Loader2 className="h-5 w-5 animate-spin text-white/50" /></div>
          : rows.length === 0 ? <div className="p-4"><ExampleRows note={total ? "Nothing matches." : "No client documents yet. Each one shows here once a client gets it in Pay & Sign (3):"} rows={[{ primary: "Cedar Point Wealth · Service Agreement: Growth", secondary: "Signed by Dana Lee · Dec 5, 10:31 AM · IP 72.14.x.x · terms v3", meta: "Signed" }]} /></div>
          : rows.map(({ e, deal, clientId, firm, signed: ok }) => (
            <div key={e.id} className="flex flex-wrap items-start gap-3 border-t border-white/[0.06] px-4 py-3 first:border-t-0">
              <FileSignature className={`mt-0.5 h-4 w-4 shrink-0 ${ok ? "text-emerald-300" : "text-white/40"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-white"><b>{firm}</b> · {e.title || TYPE[e.envelope_type] || e.envelope_type}</p>
                {(sigs[e.id] || []).map((s: any) => (
                  <p key={s.id} className="text-[11px] text-white/55">Signed by {s.signer_name} ({s.signer_email}) · {when(s.signed_at)}{s.ip_address ? ` · IP ${s.ip_address}` : ""}</p>
                ))}
                {!(sigs[e.id] || []).length && <p className="text-[11px] text-white/45">{e.sent_at ? `Sent ${when(e.sent_at)}` : `Created ${when(e.created_at)}`}{e.recipient_email ? ` · to ${e.recipient_email}` : ""}</p>}
                {e.terms_version && <p className="text-[10px] text-white/35">Terms {e.terms_version}{e.terms_sha256 ? ` · fingerprint ${e.terms_sha256.slice(0, 12)}…` : ""}</p>}
              </div>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${ok ? "bg-emerald-400/15 text-emerald-200" : "bg-white/10 text-white/60"}`}>{ok ? "Signed" : e.status === "draft" ? "Not sent" : "Waiting"}</span>
              <div className="flex gap-1.5">
                {ok && e.related_type === "crm_deal" && e.related_id && <button type="button" disabled={busy === e.related_id} onClick={() => viewPdf(e.related_id!)} className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80 hover:bg-white/5"><Eye className="h-3 w-3" />Signed PDF</button>}
                {clientId && <Link to={`/admin/won-clients/${clientId}`} className="rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80 hover:bg-white/5">Client file</Link>}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
