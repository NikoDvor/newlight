import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SETUP_KEY, emptySetup, parseSetup, type CommissionSetup } from "@/lib/commissionEligibility";

/** NewLight's commission setup (Series 65, attorney, disclosure, state survey). Read by anyone on staff. */
export function useCommissionSetup() {
  const [setup, setSetup] = useState<CommissionSetup>(emptySetup());
  const [loaded, setLoaded] = useState(false);
  const load = async () => {
    try {
      const { data } = await (supabase as any).from("nl_contractor_settings").select("value").eq("key", SETUP_KEY).maybeSingle();
      setSetup(parseSetup(data?.value));
    } catch { setSetup(emptySetup()); }
    setLoaded(true);
  };
  useEffect(() => { load(); }, []);
  const save = async (next: CommissionSetup) => {
    const { error } = await (supabase as any).from("nl_contractor_settings").upsert({ key: SETUP_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) throw error;
    setSetup(next);
  };
  return { setup, loaded, save, reload: load };
}
