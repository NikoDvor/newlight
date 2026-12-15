import { WifiOff } from "lucide-react";
import { useDbHealth } from "@/lib/dbHealth";

/** Shown while the database isn't answering, so empty pages aren't mistaken for empty data. */
export function DbDownBanner() {
  const h = useDbHealth();
  if (!h.down) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-rose-600/90 px-4 py-1.5 text-xs font-semibold text-white">
      <WifiOff className="h-3.5 w-3.5" /> Can't reach the database right now. What you see may be out of date, and saving may fail. It reconnects on its own.
    </div>
  );
}
