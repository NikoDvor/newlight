// Dec 26 2026 (Niko): the cold-calling and niche kit inside the pre-call briefing — front desk notes, next try,
// texting consent ("said yes on the call"), refund flag for bad bought leads, the Medicare call kit, the annuity
// licence flag, what a setter still needs, and the state auto-IRA line. Rules in src/lib/firmCold.ts (tested).
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { gatekeeperOf, gatekeeperLine, textState, refundFlag, refundEmail, medicareKit, annuityFlag, setterMissing, isSetter, autoIra, isResting, notYet, type Gatekeeper, type Member } from "@/lib/firmCold";
import { toast } from "sonner";

const db = supabase as any;
type AnyLead = Record<string, any> & { id: string };
const box = "mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-2.5";
const h = "text-[10px] font-bold uppercase tracking-wider text-white/45";

export function FirmColdKit({ lead, lastOutcome, me, textingApproved, firm }: { lead: AnyLead; lastOutcome?: string | null; me?: Member | null; textingApproved?: boolean; firm?: string | null }) {
  const scope = getAccountScope();
  const firmType = scope?.firmType || "ria";
  const [intake, setIntake] = useState<Record<string, any>>(lead.intake || {});
  const l = { ...lead, intake };
  const [gk, setGk] = useState<Gatekeeper>(gatekeeperOf(l) || {});
  const [editGk, setEditGk] = useState(false);
  const save = async (patch: Record<string, any>, note?: string) => {
    const next = { ...intake, ...patch };
    const { error } = await db.from("firm_nl_bdr_leads").update({ intake: next }).eq("id", lead.id);
    if (error) { toast.error(error.message); return false; }
    setIntake(next);
    if (note && scope?.clientId) {
      const { data: { user } } = await supabase.auth.getUser();
      await db.from("lead_notes").insert({ client_id: scope.clientId, lead_id: lead.id, source: "manual", category: "compliance", body: note, author: user?.id }).then(() => {}, () => {});
    }
    return true;
  };
  const business = intake.kind === "business";
  const text = textState(l, firmType, { firmApproved: textingApproved });
  const refund = refundFlag(l, lastOutcome);
  const med = medicareKit(l, firmType);
  const ann = annuityFlag(l, firmType, me);
  const missing = me && isSetter(me.position) ? setterMissing(l, firmType) : [];
  const ira = autoIra(l);
  const when = isResting(l) ? `Resting until ${new Date(intake.rest_until).toLocaleDateString()}` : notYet(l) ? `Next try ${new Date(intake.next_try_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}${intake.tries ? ` · ${intake.tries} tries so far` : ""}` : intake.tries ? `${intake.tries} tries so far` : "";

  return (
    <div>
      {when && <p className="mt-2 text-[12px] text-white/60">{when}</p>}
      {med.applies && (
        <div className={`${box} border-[hsla(38,95%,60%,.35)]`}>
          <p className={h}>Medicare call kit</p>
          <ul className="mt-1 space-y-1 text-[12.5px] text-white/80">{med.steps.map((s, i) => <li key={s} className={(i === 0 && !med.ptcOk) || (i === 1 && !med.soaOk) ? "text-[hsl(38,95%,65%)]" : ""}>• {s}</li>)}</ul>
        </div>
      )}
      {ann && <div className={`${box} border-[hsla(0,85%,60%,.35)] text-[12.5px] text-[hsl(0,85%,75%)]`}>{ann}</div>}
      {missing.length > 0 && <div className={`${box} text-[12.5px] text-white/75`}><p className={h}>Before you book (setter)</p><p className="mt-1">Still needed: {missing.join(", ")}.</p></div>}
      {(business || gatekeeperOf(l)) && (
        <div className={box}>
          <div className="flex items-center justify-between"><p className={h}>Front desk</p><button type="button" onClick={() => setEditGk(!editGk)} className="text-[11px] text-white/55 underline">{editGk ? "Close" : "Edit"}</button></div>
          {!editGk ? <p className="mt-1 text-[12.5px] text-white/80">{gatekeeperLine(gatekeeperOf(l)) || "Log the receptionist's name and who to ask for, so the next call goes straight through."}</p> : (
            <div className="mt-1 grid gap-1.5">
              {([["name", "Receptionist's name"], ["decision_maker", "Who to ask for"], ["best_time", "Best time to reach them"], ["note", "Note"]] as const).map(([k, p]) => (
                <input key={k} value={(gk as any)[k] || ""} onChange={(e) => setGk({ ...gk, [k]: e.target.value })} placeholder={p} className="rounded border border-white/15 bg-transparent px-2 py-1 text-[12.5px] text-white" />
              ))}
              <button type="button" onClick={async () => { if (await save({ gatekeeper: { ...gk, updated_at: new Date().toISOString() } })) { setEditGk(false); toast.success("Saved"); } }} className="rounded-md bg-white/10 py-1 text-[12px] text-white">Save</button>
            </div>
          )}
        </div>
      )}
      <div className={box}>
        <p className={h}>Texting</p>
        <p className={`mt-1 text-[12.5px] ${text.allowed ? "text-[hsl(142,72%,62%)]" : "text-white/70"}`}>{text.allowed ? "OK to text · " : ""}{text.reason}</p>
        {!text.allowed && !intake.text_consent && med.applies === false && (
          <button type="button" onClick={async () => { if (await save({ text_consent: { at: new Date().toISOString(), how: "said yes on a call", by: me?.full_name || null } }, "Said yes to texts on the call.")) toast.success("Texting unlocked for this lead"); }}
            className="mt-1.5 rounded-md border border-white/15 px-2 py-1 text-[11.5px] text-white/85">They said yes to texts on the call</button>
        )}
        <p className="mt-1 text-[10.5px] text-white/40">Every text ends with "Reply STOP to opt out." STOP is honored right away.</p>
      </div>
      {refund && (() => { const e = refundEmail(l, refund, firm || null); return (
        <div className={`${box} border-[hsla(197,100%,60%,.3)]`}>
          <p className={h}>Ask for a refund</p>
          <p className="mt-1 text-[12.5px] text-white/80">{refund.vendor} lead marked "{refund.reason}". {refund.daysLeft} day{refund.daysLeft === 1 ? "" : "s"} left to return it (by {refund.deadline}).</p>
          <a href={`mailto:?subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(e.body)}`} className="mt-1.5 inline-block rounded-md border border-white/15 px-2 py-1 text-[11.5px] text-white/85">Open the return email</a>
        </div>); })()}
      {ira && <div className={box}><p className={h}>State retirement mandate</p><p className="mt-1 text-[12.5px] text-white/80">{ira.line}</p></div>}
    </div>
  );
}
