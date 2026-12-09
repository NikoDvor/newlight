import { useEffect, useState } from "react";

/** Live countdown to a date: "Due in 3d 4h 12m", or red "Overdue 2d 5h" once past. */
export function Countdown({ to, label = "Due", className = "" }: { to: string | Date; label?: string; className?: string }) {
  const target = typeof to === "string" ? Date.parse(to) : to.getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  if (!Number.isFinite(target)) return null;
  const diff = target - now;
  const abs = Math.abs(diff);
  const d = Math.floor(abs / 86_400_000), h = Math.floor((abs % 86_400_000) / 3_600_000), m = Math.floor((abs % 3_600_000) / 60_000);
  const span = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
  const late = diff < 0;
  const soon = !late && diff < 3 * 86_400_000;
  return (
    <span className={`font-semibold tabular-nums ${late ? "text-red-300" : soon ? "text-amber-300" : "text-emerald-300"} ${className}`}>
      {late ? `Overdue ${span}` : `${label} in ${span}`}
    </span>
  );
}
