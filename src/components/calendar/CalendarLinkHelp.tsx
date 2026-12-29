import { useState } from "react";
import { CALENDAR_LINK_STEPS } from "@/lib/calendarLinkHelp";

/** "Where do I find this?" under a calendar link box: per-app directions, folded until opened. */
export function CalendarLinkHelp({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`text-[11px] text-white/45 ${className}`}>
      <button type="button" onClick={() => setOpen(!open)} className="underline underline-offset-2 hover:text-white/70">{open ? "Hide directions" : "Where do I find their calendar link?"}</button>
      {open && (
        <div className="mt-1.5 space-y-1 rounded-lg border border-white/10 bg-white/[0.03] p-2">
          {CALENDAR_LINK_STEPS.map((s) => <p key={s.app}><b className="text-white/70">{s.app}:</b> {s.steps}</p>)}
          <p className="text-white/35">Only the busy times are read, never what the events are. Busy times then block their booking links within the hour.</p>
        </div>
      )}
    </div>
  );
}
