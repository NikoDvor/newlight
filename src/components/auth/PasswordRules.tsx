// Dec 28 2026: live checklist under a new-password box (rules in src/lib/passwordRules.ts).
// Dec 29 2026 (Niko): a fourth line checks the leaked-password list as they type (src/lib/passwordLeak.ts).
import { useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { passwordChecks } from "@/lib/passwordRules";
import { isLeakedPassword } from "@/lib/passwordLeak";

type Leak = "idle" | "checking" | "ok" | "leaked" | "unknown";

export function PasswordRules({ value, className = "" }: { value: string; className?: string }) {
  const checks = passwordChecks(value);
  const basicOk = checks.every((c) => c.ok);
  const [leak, setLeak] = useState<Leak>("idle");
  useEffect(() => {
    if (!basicOk) { setLeak("idle"); return; }
    let live = true; setLeak("checking");
    const t = setTimeout(async () => {
      const r = await isLeakedPassword(value);
      if (live) setLeak(r === true ? "leaked" : r === false ? "ok" : "unknown");
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [value, basicOk]);
  return (
    <ul className={`mt-1.5 space-y-0.5 text-[11px] ${className}`} aria-live="polite">
      {checks.map((c) => (
        <li key={c.key} className={`flex items-center gap-1.5 ${c.ok ? "text-emerald-400" : "text-white/45"}`}>
          {c.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}{c.label}
        </li>
      ))}
      {leak !== "unknown" && (
        <li className={`flex items-center gap-1.5 ${leak === "ok" ? "text-emerald-400" : leak === "leaked" ? "text-red-400 font-semibold" : "text-white/45"}`}>
          {leak === "checking" ? <Loader2 className="h-3 w-3 animate-spin" /> : leak === "ok" ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
          {leak === "leaked" ? "Found in a data breach, too easy to guess. Pick a different one." : "Not a known leaked or common password"}
        </li>
      )}
    </ul>
  );
}
