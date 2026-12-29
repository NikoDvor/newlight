// Dec 26 2026 (Niko): the manager view of the firm Dialer — cost per client by lead source (spend entered here),
// caller-ID health, opt-outs and their 10-business-day deadline, bad bought leads to return, the Medicare season
// (insurance) and the one-click approval packet for a broker-dealer's compliance department (advisor / hybrid).
// Rules in src/lib/firmCold.ts (tested). Nothing here is shown to salespeople.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { costBySource, numberHealth, optOutDeadline, refundFlag, medicareSeason, sourceOf } from "@/lib/firmCold";
import { toast } from "sonner";

const db = supabase as any;
type AnyLead = Record<string, any> & { id: string };
const card = "rounded-lg border border-white/10 bg-white/[0.02] p-2.5";
const h = "text-[10px] font-bold uppercase tracking-wider text-white/45";
const money = (n: number | null) => (n == null ? "—" : `$${n.toLocaleString()}`);

export function FirmDialerInsights({ leads, lastOutcome, firm }: { leads: AnyLead[]; lastOutcome: (id: string) => string | undefined; firm?: string | null }) {
  const scope = getAccountScope();
  const t = scope?.firmType || "ria";
  const [settings, setSettings] = useState<any>(null);
  const [spend, setSpend] = useState<Record<string, number>>({});
  const [calls, setCalls] = useState<any[]>([]);
  const [dnc, setDnc] = useState<any[]>([]);
  useEffect(() => {
    if (!scope?.clientId) return;
    db.from("firm_compliance_settings").select("dialer_settings").eq("client_id", scope.clientId).maybeSingle().then(({ data }: any) => { setSettings(data?.dialer_settings || {}); setSpend(data?.dialer_settings?.source_spend || {}); }).catch(() => {});
    db.from("voice_calls").select("from_number, status, duration_sec, created_at").eq("client_id", scope.clientId).gte("created_at", new Date(Date.now() - 14 * 86_400_000).toISOString()).limit(5000).then(({ data }: any) => setCalls(data || [])).catch(() => {});
    db.from("firm_dnc").select("phone_normalized, reason, created_at").eq("client_id", scope.clientId).gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(50).then(({ data }: any) => setDnc(data || [])).catch(() => {});
  }, [scope?.clientId]);

  const sources = useMemo(() => costBySource(leads, spend), [leads, spend]);
  const health = useMemo(() => numberHealth(calls), [calls]);
  const refunds = useMemo(() => leads.map((l) => ({ l, f: refundFlag(l, lastOutcome(l.id)) })).filter((x) => x.f), [leads, lastOutcome]);
  const saveSpend = async () => {
    if (!scope?.clientId) return;
    const next = { ...(settings || {}), source_spend: Object.fromEntries(Object.entries(spend).filter(([, v]) => Number(v) > 0)) };
    const { error } = await db.from("firm_compliance_settings").update({ dialer_settings: next }).eq("client_id", scope.clientId);
    if (error) toast.error(error.message); else { setSettings(next); toast.success("Spend saved"); }
  };

  return (
    <div className="grid gap-2.5">
      <div className={card}>
        <p className={h}>Cost per client by source (this month's spend)</p>
        <table className="mt-1.5 w-full text-[12px]"><thead><tr className="text-left text-white/45"><th className="py-0.5 font-normal">Source</th><th className="font-normal">Leads</th><th className="font-normal">Booked</th><th className="font-normal">Won</th><th className="font-normal">Spend</th><th className="font-normal">Per lead</th><th className="font-normal">Per client</th></tr></thead>
          <tbody>{(sources.length ? sources : [{ source: "Your lead sources show here", leads: 0, booked: 0, won: 0, spend: 0, perLead: null, perClient: null }]).map((r) => (
            <tr key={r.source} className="border-t border-white/[0.06] text-white/80"><td className="py-1">{r.source}</td><td>{r.leads}</td><td>{r.booked}</td><td>{r.won}</td>
              <td><input inputMode="numeric" value={spend[r.source] ?? ""} onChange={(e) => setSpend({ ...spend, [r.source]: Number(e.target.value.replace(/\D/g, "")) || 0 })} placeholder="$0" className="w-20 rounded border border-white/15 bg-transparent px-1 py-0.5 text-[12px] text-white" /></td>
              <td>{money(r.perLead)}</td><td className={r.perClient && r.perClient > 4000 ? "text-[hsl(0,85%,72%)]" : ""}>{money(r.perClient)}</td></tr>))}</tbody></table>
        <div className="mt-1.5 flex items-center justify-between"><p className="text-[10.5px] text-white/40">Typical advisor cost to win a client is about $2,551 (Kitces 2026). Red = a source to cut or renegotiate.</p><button type="button" onClick={saveSpend} className="rounded-md bg-white/10 px-2 py-1 text-[11px] text-white">Save spend</button></div>
      </div>

      {refunds.length > 0 && (
        <div className={card}><p className={h}>Bad bought leads to return ({refunds.length})</p>
          <ul className="mt-1 space-y-0.5 text-[12px] text-white/80">{refunds.slice(0, 10).map(({ l, f }) => <li key={l.id}>{l.owner_name || l.business_name} · {f!.vendor} · {f!.reason} · <span className="text-[hsl(38,95%,62%)]">{f!.daysLeft} days left</span></li>)}</ul>
          <p className="mt-1 text-[10.5px] text-white/40">Open each lead's briefing to send the return email.</p></div>
      )}

      <div className={card}><p className={h}>Caller ID health (last 14 days)</p>
        {health.length ? <ul className="mt-1 space-y-0.5 text-[12px] text-white/80">{health.map((n) => <li key={n.number}>{n.number} · {n.dials} dials · {n.answerRate}% answered · <span className={n.health === "healthy" ? "text-[hsl(142,72%,60%)]" : n.health === "warming up" ? "text-white/50" : "text-[hsl(0,85%,72%)]"}>{n.health}</span></li>)}</ul>
          : <p className="mt-1 text-[12px] text-white/50">Example: (201) 555-0100 · 240 dials · 18% answered · healthy. Shows once your team calls from the app.</p>}
        <p className="mt-1 text-[10.5px] text-white/40">Keep 1–2 numbers per rep in your area code, ramp new numbers up over a few days, and don't swap numbers to dodge labels.</p></div>

      <div className={card}><p className={h}>Do Not Call requests (last 30 days)</p>
        {dnc.length ? <ul className="mt-1 space-y-0.5 text-[12px] text-white/80">{dnc.slice(0, 10).map((d) => <li key={d.phone_normalized + d.created_at}>…{String(d.phone_normalized).slice(-4)} · {d.reason || "Asked not to be called"} · honor by {optOutDeadline(d.created_at).toLocaleDateString()}</li>)}</ul>
          : <p className="mt-1 text-[12px] text-white/50">None yet. When someone says "stop calling me", the number is blocked on every channel at once.</p>}</div>

      {(() => {
        const objs = leads.flatMap((l) => (l.intake?.ai_objections || []) as { objection: string; answer: string; handled: boolean }[]);
        const counts = new Map<string, { n: number; best?: string }>();
        for (const o of objs) { const k = o.objection.trim().toLowerCase(); const c = counts.get(k) || { n: 0 }; c.n++; if (o.handled && !c.best) c.best = o.answer; counts.set(k, c); }
        const top = [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 8);
        return (
          <div className={card}><p className={h}>Objection library (from AI call notes)</p>
            {top.length ? <ul className="mt-1 space-y-1 text-[12px] text-white/80">{top.map(([k, v]) => <li key={k}><b className="text-white">"{k}"</b> · heard {v.n}×{v.best && <div className="text-white/55">What worked: {v.best}</div>}</li>)}</ul>
              : <p className="mt-1 text-[12px] text-white/50">Example: "I already have an advisor" · heard 14× · What worked: "Most of our clients did too — we're a second opinion, not a replacement." Fills in once AI call notes are on (Form 4 → Dialer).</p>}</div>
        );
      })()}

      {t === "insurance" && (
        <div className={card}><p className={h}>Medicare season</p>
          <ul className="mt-1 space-y-0.5 text-[12px] text-white/80">{medicareSeason().map((w) => <li key={w.name}>{w.name}: {w.start} → {w.end} · {w.active ? <span className="text-[hsl(142,72%,60%)]">open now</span> : `${w.daysTo} days away`}</li>)}</ul>
          <p className="mt-1 text-[10.5px] text-white/40">Medicare is inbound and permission-only: send mail and run ads to the right ZIP codes before each window, then call the people who reply.</p></div>
      )}

      {(t === "advisor" || t === "hybrid") && (
        <div className={card}><p className={h}>Approval packet for your broker-dealer</p>
          <p className="mt-1 text-[12px] text-white/70">One document for your compliance department: what the Dialer records and keeps, calling rules, texting controls, opt-outs and data security.</p>
          <button type="button" onClick={() => approvalPacket(firm || "Your firm", t)} className="mt-1.5 rounded-md border border-white/15 px-2 py-1 text-[11.5px] text-white/85">Open the packet (print or save as PDF)</button></div>
      )}
      <p className="text-[10.5px] text-white/35">Sources come from each lead's vendor or lead source ({[...new Set(leads.map(sourceOf))].slice(0, 4).join(", ") || "none yet"}).</p>
    </div>
  );
}

function approvalPacket(firm: string, t: string) {
  const w = window.open("", "_blank");
  if (!w) { toast.error("Allow pop-ups to open the packet"); return; }
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
  const sec = (title: string, items: string[]) => `<h2>${esc(title)}</h2><ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
  w.document.write(`<!doctype html><html><head><title>${esc(firm)} · Dialer approval packet</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:32px auto;color:#111;line-height:1.5}h1{font-size:22px}h2{font-size:16px;margin-top:22px}li{margin:3px 0}.n{color:#555;font-size:13px}</style></head><body>
<h1>${esc(firm)} · Sales Dialer approval packet</h1><p class="n">Prepared by NewLight for the firm's Chief Compliance Officer and supervising principal. ${new Date().toLocaleDateString()}. This describes the software's controls; the firm's compliance department decides what is approved.</p>
${sec("What the Dialer is", ["A calling workspace inside the firm's own NewLight account. Reps call prospects and clients one at a time (single line; no predictive, parallel or AI-voice dialing, no voicemail drops).", "Each firm's data is separate; other firms and NewLight's own sales team cannot see it."])}
${sec("Calling rules enforced by the software", ["Calls only inside the strictest window for the prospect's state (FINRA 3230: 8am–9pm; Florida, Oklahoma, Maryland: 8am–8pm), checked on the server before every in-app call.", "At most 3 attempts per number per 24 hours.", "The firm's Do-Not-Call list and the National Do-Not-Call registry upload block numbers on every channel at once; a spoken or texted opt-out is recorded at the time it is made.", "Caller ID shows a number registered to the firm."])}
${sec("Texting", [t === "advisor" || t === "hybrid" ? "Off until the CCO approves and message archiving is connected (BCC/journaling to the firm's archiver)." : "Only after consent.", "Texts unlock per prospect only after the prospect agrees (recorded with date and wording). Every text includes \"Reply STOP to opt out\", honored immediately."])}
${sec("Records and exports", ["Calls, outcomes, notes, form answers, texts, emails, consents, opt-outs and record changes are kept and exportable (Compliance → Exam Export, CSV or one zip).", "Call recordings (if the firm turns recording on) play a notice to the prospect; AI call notes are off unless the firm turns them on.", "Change log: who changed what and when, kept permanently."])}
${sec("Scripts and templates", ["Call scripts, objection answers and follow-up emails come from the firm's own approved library; marketing content goes through the firm's approval queue with a compliance scan before use."])}
${sec("Security", ["Hosted on Supabase (Postgres with row-level security). Two-step sign-in and 30-minute idle sign-out available per firm.", "NewLight acts as a service provider under Reg S-P and notifies the firm of any breach affecting its data."])}
${sec("Contacts", ["NewLight: team@newlightgen.com · 805-836-3557"])}
<script>setTimeout(()=>print(),400)</script></body></html>`);
  w.document.close();
}
