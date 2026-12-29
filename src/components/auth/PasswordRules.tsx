// Dec 28 2026: live checklist under a new-password box (rules in src/lib/passwordRules.ts).
import { Check, X } from "lucide-react";
import { passwordChecks } from "@/lib/passwordRules";

export function PasswordRules({ value, className = "" }: { value: string; className?: string }) {
  return (
    <ul className={`mt-1.5 space-y-0.5 text-[11px] ${className}`} aria-live="polite">
      {passwordChecks(value).map((c) => (
        <li key={c.key} className={`flex items-center gap-1.5 ${c.ok ? "text-emerald-400" : "text-white/45"}`}>
          {c.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}{c.label}
        </li>
      ))}
    </ul>
  );
}
