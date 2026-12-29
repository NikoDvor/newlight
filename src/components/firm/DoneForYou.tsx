// Done-for-you note (Dec 26 2026, Niko: everything is done by the NewLight team or automatically). Sits at the top of
// a firm setup screen and says what the marketing team does there and what, if anything, needs the firm.
import { Sparkles } from "lucide-react";
export function DoneForYou({ does, you }: { does: string; you?: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-sky-400/20 bg-sky-400/[0.05] px-3 py-2.5 text-[12px] text-white/75">
      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
      <p><b className="text-white/90">Done for you:</b> {does}{you ? <> <span className="text-white/55">Only you: {you}</span></> : null}</p>
    </div>
  );
}
