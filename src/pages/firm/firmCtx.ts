// The firm that's open, for the firm-only pages (households, policies, health, vault, forms, CRM import).
// Reads the account scope set by FirmAdminLayout.
import { getAccountScope } from "@/lib/accountScope";
import { firmWords } from "@/lib/firmWorkspace";

export function useFirm() {
  const s = getAccountScope();
  if (!s) throw new Error("useFirm outside a firm account");
  return {
    firm: { id: s.clientId, business_name: s.name, firm_type: s.firmType, service_package: null as string | null, active_steps: s.steps },
    steps: s.steps,
    words: firmWords(s.firmType),
  };
}
