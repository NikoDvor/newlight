// Firm-only modules (Dec 15 2026): Positions & Access, and the plan for modules not built yet.
import { useLocation, Navigate, useNavigate } from "react-router-dom";
import { CheckCircle2, Clock } from "lucide-react";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { getAccountScope } from "@/lib/accountScope";
import { moduleForPath } from "@/lib/firmModules";
import FirmPositions from "./FirmPositions";
import FirmLeadSourcing from "./FirmLeadSourcing";
import FirmGetLeads from "./FirmGetLeads";
import FirmClients from "./FirmClients";
import FirmAccounts from "./FirmAccounts";
import FirmMonitoring from "./FirmMonitoring";
import FirmImport from "./FirmImport";
import FirmVault from "./FirmVault";
import FirmForms from "./FirmForms";
import { ChannelProfiles, Referrals, Results, Training } from "./FirmGrowth";
import { ApprovalQueue, ApprovedLibrary, ContactRules, Disclosures, ExamExport, ReviewsPolicy } from "./FirmCompliance";

export default function FirmModulePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const scope = getAccountScope();
  if (!scope) return <Navigate to="/firm" replace />;
  const mod = moduleForPath(location.pathname, scope.firmType);
  if (!mod) return <Navigate to="/firm" replace />;
  if (mod.key === "positions") return <FirmPositions />;
  if (mod.key === "lead-sourcing") return <FirmLeadSourcing />;
  if (mod.key === "my-get-leads") return <FirmGetLeads />;
  if (mod.key === "households") return <FirmClients />;
  if (mod.key === "accounts") return <FirmAccounts />;
  if (mod.key === "health") return <FirmMonitoring />;
  if (mod.key === "crm-import") return <FirmImport />;
  if (mod.key === "vault") return <FirmVault />;
  if (mod.key === "forms") return <FirmForms />;
  if (mod.key === "approvals") return <ApprovalQueue />;
  if (mod.key === "library") return <ApprovedLibrary />;
  if (mod.key === "disclosures") return <Disclosures />;
  if (mod.key === "contact-rules") return <ContactRules />;
  if (mod.key === "reviews-policy") return <ReviewsPolicy />;
  if (mod.key === "exam-export") return <ExamExport />;
  if (mod.key === "gbp") return <ChannelProfiles key="gbp" channel="gbp" />;
  if (mod.key === "linkedin") return <ChannelProfiles key="linkedin" channel="linkedin" />;
  if (mod.key === "results") return <Results />;
  if (mod.key === "referrals") return <Referrals />;
  if (mod.key === "training") return <Training />;

  return (
    <div className="space-y-6">
      <NewLightHero title={mod.title} subtitle={mod.description}>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
          <Clock className="h-3.5 w-3.5" /> Coming next
        </span>
      </NewLightHero>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-white/10 p-5 lg:col-span-2" style={{ background: "hsla(218,42%,10%,.7)" }}>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[hsl(197,92%,68%)]/80">What this module will do</p>
          <ul className="mt-3 space-y-2.5">
            {(mod.plan || []).map((line) => (
              <li key={line} className="flex items-start gap-2.5 text-sm text-white/75">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--nl-neon))]" />{line}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-white/10 p-5" style={{ background: "hsla(218,42%,10%,.7)" }}>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: "hsla(211,96%,60%,.12)" }}>
              <mod.icon className="h-5 w-5 text-[hsl(var(--nl-neon))]" />
            </div>
            <p className="text-sm font-semibold text-white">{mod.title}</p>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-white/50">This module is planned for {scope.name}. Until it's built, the rest of the app works as normal.</p>
          <button onClick={() => navigate("/firm")} className="mt-4 rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70 hover:text-white">Back to dashboard</button>
        </div>
      </div>
    </div>
  );
}
