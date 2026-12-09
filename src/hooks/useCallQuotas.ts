import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { DAILY_DIAL_GOAL } from "@/lib/bdrCalendar";

/**
 * Each person's daily call quota (employee_profiles.daily_call_target, set on Team → Salesmen).
 * quotaOf(uid) falls back to the old flat goal (250) until the profile is loaded or if none is set.
 */
export function useCallQuotas() {
  const [quotas, setQuotas] = useState<Record<string, number>>({});
  useEffect(() => {
    (supabase as any).from("employee_profiles").select("user_id, daily_call_target").then(({ data }: any) => {
      const m: Record<string, number> = {};
      (data || []).forEach((r: any) => { if (r.user_id && Number(r.daily_call_target) > 0) m[r.user_id] = Number(r.daily_call_target); });
      setQuotas(m);
    });
  }, []);
  const quotaOf = (uid: string | null | undefined) => (uid && quotas[uid]) || DAILY_DIAL_GOAL;
  return { quotas, quotaOf };
}
