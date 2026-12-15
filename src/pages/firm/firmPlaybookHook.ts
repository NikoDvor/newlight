import { useCallback, useEffect, useState } from "react";
import { db } from "./firmUi";
import { normalizePlaybook, type Playbook } from "@/lib/firmPlaybook";

/** The firm's playbook (firm_templates kind 'playbook'), or the starter for its type. */
export function usePlaybook(clientId: string, firmType: string | null) {
  const [pb, setPb] = useState<Playbook>(() => normalizePlaybook(null, firmType as any));
  const [saved, setSaved] = useState(false);
  const load = useCallback(async () => {
    const { data } = await db.from("firm_templates").select("content").eq("client_id", clientId).eq("kind", "playbook").maybeSingle();
    setPb(normalizePlaybook(data?.content, firmType as any)); setSaved(!!data?.content);
  }, [clientId, firmType]);
  useEffect(() => { load(); }, [load]);
  return { pb, saved, reload: load };
}
