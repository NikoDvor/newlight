import { Link, Navigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { RecoveryQuestionSetup } from "@/components/auth/RecoveryQuestionSetup";
import { SUPPORT_EMAIL, SUPPORT_PHONE_DISPLAY } from "@/lib/recoveryQuestions";

export default function AccountSecurity() {
  const { user, isSessionLoading } = useWorkspace();
  if (isSessionLoading) return null;
  if (!user) return <Navigate to="/auth?redirect=/account-security" replace />;
  return (
    <div className="min-h-screen px-4 py-10 flex justify-center" style={{ background: "hsl(222,38%,5%)" }}>
      <div className="w-full max-w-md space-y-6">
        <Link to="/dashboard" className="text-xs text-white/50 hover:text-white/80 inline-flex items-center gap-1"><ArrowLeft className="h-3 w-3" />Back</Link>
        <div>
          <h1 className="text-2xl font-bold text-white">Account security</h1>
          <p className="text-sm text-white/55 mt-1">Ways to get back into your account if you forget your password.</p>
        </div>
        <section className="rounded-2xl p-5 space-y-3" style={{ background: "hsl(222,38%,9%)", border: "1px solid hsla(211,60%,40%,.3)" }}>
          <h2 className="text-sm font-semibold text-white">Security question</h2>
          <p className="text-xs text-white/55">Pick one question and type an answer. On the sign-in screen, choose "Forgot password" then "Answer my security question."</p>
          <RecoveryQuestionSetup />
        </section>
        <section className="rounded-2xl p-5 space-y-1 text-sm text-white/65" style={{ background: "hsl(222,38%,9%)", border: "1px solid hsla(211,60%,40%,.3)" }}>
          <h2 className="text-sm font-semibold text-white">Other ways in</h2>
          <p>Email reset link: always available.</p>
          <p>Approve from a signed-in device: works as long as you're logged in on another phone or computer.</p>
          <p>Support: {SUPPORT_EMAIL} or call {SUPPORT_PHONE_DISPLAY}.</p>
        </section>
      </div>
    </div>
  );
}
