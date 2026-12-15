import { useCallback, useEffect, useState } from "react";
import { db } from "./firmUi";
import { defaultTemplate, type TemplateKind } from "@/lib/firmWorkspace";

/** A firm's saved template for one kind, or its firm-type default when none is saved. */
export function useFirmTemplate(clientId: string, firmType: string | null, kind: TemplateKind) {
  const [items, setItems] = useState<string[]>(defaultTemplate(firmType, kind));
  const [saved, setSaved] = useState(false);
  const load = useCallback(async () => {
    const { data } = await db.from("firm_templates").select("content").eq("client_id", clientId).eq("kind", kind).maybeSingle();
    if (Array.isArray(data?.content) && data.content.length) { setItems(data.content); setSaved(true); }
    else { setItems(defaultTemplate(firmType, kind)); setSaved(false); }
  }, [clientId, firmType, kind]);
  useEffect(() => { load(); }, [load]);
  return { items, saved, reload: load };
}
