import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Scale, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { SlideBody } from "@/components/academy/ContentBlocks";

/**
 * "Is commission allowed?" (Dec 18 2026, Niko) — one tap from the Dialer and the home pages. Says who qualifies, then the
 * training chapter (Our Offer → "Growth after 90 days — retainer or commission"): which
 * firm types qualify, the SEC / FINRA / NAIC rules with their dates, and what to say.
 */
const CHAPTER_ID = "34cc5062-bd91-4da2-bf2e-bbbbce826bad";

/** The rules, with their dates (same as the training chapter). */
const RULES = [
  {
    name: "SEC Marketing Rule — Rule 206(4)-1", law: "Investment Advisers Act of 1940 · U.S. Securities and Exchange Commission", allows: true, verdict: "Allows commission for RIAs",
    dates: ["Adopted Dec 22, 2020", "In effect May 4, 2021", "Full compliance Nov 4, 2022"],
    what: "A registered investment adviser may pay a third party (a \"promoter\") for bringing in clients — including pay based on results — with a written agreement, a disclosure to prospects, the adviser's oversight, and no disqualified promoter. It replaced the old Cash Solicitation Rule, Rule 206(4)-3 (1979).",
  },
  {
    name: "FINRA Rule 2040 — Payments to Unregistered Persons", law: "Financial Industry Regulatory Authority", allows: false, verdict: "Why broker-dealer advisors are retainer only",
    dates: ["In effect Aug 24, 2015"],
    what: "A broker-dealer can't share commissions with anyone not registered as a broker-dealer. So we never take a cut of brokerage business — and hybrid firms pay commission on advisory fees only.",
  },
  {
    name: "NAIC Producer Licensing Model Act — Section 13", law: "National Association of Insurance Commissioners", allows: false, verdict: "Why insurance firms are retainer only",
    dates: ["Adopted 2000"],
    what: "Commission on insurance sales can only be paid to a licensed insurance producer.",
  },
];

// Dec 24 2026 (Niko): NewLight's own commission rule — never shown inside a client firm's account.
export function CommissionAllowedButton(props: { compact?: boolean }) {
  return getAccountScope() ? null : <CommissionAllowedInner {...props} />;
}
function CommissionAllowedInner({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    if (!open || content != null) return;
    (async () => {
      const db = supabase as any;
      const { data } = await db.from("nl_training_chapters").select("content, chapter_number, module_id").eq("id", CHAPTER_ID).maybeSingle();
      setContent((data?.content || "").replace(/^#[^\n]*\n+/, ""));
      if (data?.module_id) {
        const { data: m } = await db.from("nl_training_modules").select("module_number").eq("id", data.module_id).maybeSingle();
        if (m) setLink(`${window.location.pathname.startsWith("/admin") ? "/admin/training-center" : "/employee/training"}/m/${m.module_number}/c/${data.chapter_number}`);
      }
    })();
  }, [open, content]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-400/10 font-semibold text-violet-100 hover:bg-violet-400/20 ${compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs"}`}>
        <Scale className="h-3.5 w-3.5" />Is commission allowed?
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[88vh] max-w-2xl space-y-3 overflow-y-auto border-white/10 bg-[hsl(222,47%,8%)] text-white">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Scale className="h-5 w-5 text-violet-300" />Is commission allowed?</DialogTitle></DialogHeader>
          <div className="flex items-start gap-2 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /><span><b>Yes — for RIAs and hybrid firms</b> (hybrid: advisory fees only). Advisors at broker-dealers, insurance firms and recruiters get the retainer.</span></div>
          {/* Dec 18 2026 (Niko): the rules and their dates first, so a salesman can name them on the call. */}
          <div className="space-y-2">
            {RULES.map((r) => (
              <div key={r.name} className={`rounded-lg border p-3 ${r.allows ? "border-emerald-400/30 bg-emerald-400/[0.06]" : "border-white/10 bg-white/[0.03]"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="text-sm font-semibold text-white">{r.name}</div>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${r.allows ? "bg-emerald-400/20 text-emerald-100" : "bg-white/10 text-white/70"}`}>{r.verdict}</span>
                </div>
                <div className="text-[12px] text-white/60">{r.law}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">{r.dates.map((d) => <span key={d} className="rounded border border-white/10 bg-black/20 px-1.5 py-0.5 text-[11px] text-white/80">{d}</span>)}</div>
                <p className="mt-1.5 text-[12.5px] text-white/80">{r.what}</p>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-violet-400/30 bg-violet-400/[0.07] p-3 text-[13px] text-white/90">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-violet-200">Say it like this</div>
            "Yes — for registered investment advisers it's allowed under the SEC's Marketing Rule, Rule 206(4)-1 under the Investment Advisers Act of 1940. It's been in effect since May 2021, with full compliance required from November 2022. It lets an RIA pay a promoter based on results, with a written agreement and a disclosure — both are built into our agreement. Have your compliance officer take a look; they'll recognize it."
          </div>
          <p className="text-[11px] text-white/40">Not legal advice — name the rule, and have the firm's own compliance officer review it.</p>
          <details className="rounded-lg border border-white/10 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-white/80">Full training chapter (pricing, scripts for hybrid / broker-dealer / insurance)</summary>
            {content == null ? <Loader2 className="mt-2 h-4 w-4 animate-spin text-white/50" /> : <div className="mt-2 text-[14px]"><SlideBody slide={content} /></div>}
          </details>
          {link && <Link to={link} onClick={() => setOpen(false)} className="text-xs text-sky-300 hover:underline">Open the full chapter in Training →</Link>}
        </DialogContent>
      </Dialog>
    </>
  );
}
