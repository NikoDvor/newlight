import { useCallback, useEffect, useState } from "react";
import { db } from "./firmUi";
import type { Firm4State } from "@/lib/firmActivation";

/** The firm's Form 4 activation record (activation_drafts "firm-form-4"). Readable by NewLight admins today. */
export function useFirmDraft(clientId: string) {
  const [draft, setDraft] = useState<Partial<Firm4State> | null>(null);
  const [rowId, setRowId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const { data } = await db.from("activation_drafts").select("id, form_data").eq("client_id", clientId).eq("draft_name", "firm-form-4").maybeSingle();
    setDraft((data?.form_data as Partial<Firm4State>) || null); setRowId(data?.id || null); setLoading(false);
  }, [clientId]);
  useEffect(() => { load(); }, [load]);
  const save = useCallback(async (patch: Partial<Firm4State>) => {
    if (!rowId) return { error: { message: "No activation record for this firm yet." } };
    const next = { ...(draft || {}), ...patch };
    const r = await db.from("activation_drafts").update({ form_data: next, updated_at: new Date().toISOString() }).eq("id", rowId);
    if (!r.error) setDraft(next);
    return r;
  }, [rowId, draft]);
  return { draft, loading, save, reload: load };
}
