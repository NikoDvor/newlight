import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Lock, Scale, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { SlideBody } from "@/components/academy/ContentBlocks";
import { useCommissionSetup } from "@/hooks/useCommissionSetup";
import { setupReady } from "@/lib/commissionEligibility";

/**
 * "Is commission allowed?" (Dec 18 2026, Niko) — one tap from the Dialer and the home pages. Shows whether commission is
 * switched on right now, then the training chapter (Our Offer → "Growth after 90 days — retainer or commission"): which
 * firm types qualify, the SEC / FINRA / NAIC rules with their dates, and what to say.
 */
const CHAPTER_ID = "34cc5062-bd91-4da2-bf2e-bbbbce826bad";

export function CommissionAllowedButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const { setup, loaded } = useCommissionSetup();
  const on = setupReady(setup);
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
        <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto border-white/10 bg-[hsl(222,47%,8%)] text-white">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Scale className="h-5 w-5 text-violet-300" />Is commission allowed?</DialogTitle></DialogHeader>
          {!loaded ? <Loader2 className="h-4 w-4 animate-spin text-white/50" /> : on ? (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /><span><b>Commission is ON</b> — offer it to <b>RIAs</b> and <b>hybrid firms</b> (advisory fees only). Everyone else gets the retainer.</span></div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" /><span><b>Commission isn't switched on yet</b> — NewLight's commission paperwork isn't all done. Sell the <b>retainer</b> to everyone for now.</span></div>
          )}
          {content == null ? <Loader2 className="h-4 w-4 animate-spin text-white/50" /> : <div className="text-[14px]"><SlideBody slide={content} /></div>}
          {link && <Link to={link} onClick={() => setOpen(false)} className="text-xs text-sky-300 hover:underline">Open the full chapter in Training →</Link>}
        </DialogContent>
      </Dialog>
    </>
  );
}
