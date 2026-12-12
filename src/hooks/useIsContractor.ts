import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// 1099 contractors set their own hours and pace, so targets are shown to them as a suggested pace,
// never as a required quota. W-2 salesmen (no contractor packet) keep the quota wording.
let cached: boolean | null = null;

export function useIsContractor(): boolean {
  const [isC, setIsC] = useState<boolean>(cached ?? false);
  useEffect(() => {
    if (cached != null) return;
    let alive = true;
    supabase.rpc("nl_contractor_my_packet" as any).then(({ data }) => {
      cached = !!data;
      if (alive) setIsC(cached);
    });
    return () => { alive = false; };
  }, []);
  return isC;
}
