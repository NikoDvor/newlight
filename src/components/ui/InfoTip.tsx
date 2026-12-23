import { HelpCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** A small "?" that opens a plain-language explanation (Form 4 and other setup screens). */
export function InfoTip({ text, label = "What is this?" }: { text: string; label?: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} onClick={(e) => e.stopPropagation()} className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-white/40 hover:text-white">
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="max-w-xs border-white/15 bg-[hsl(218,42%,12%)] text-[12px] leading-relaxed text-white/85">{text}</PopoverContent>
    </Popover>
  );
}
