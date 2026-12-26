// White label (Dec 26 2026): sign-in, setup and reset pages show the firm's look when the link carries ?firm=<slug>
// (team invites and reset emails add it) or the device last used a firm account. Staff links carry neither.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { applyBrand, cleanBrand, rememberBrand, rememberedBrand, type FirmBrand } from "@/lib/firmBrand";

export function useFirmBrand(): FirmBrand | null {
  const param = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("firm") : null;
  const [brand, setBrand] = useState<FirmBrand | null>(() => (param ? null : rememberedBrand()));
  useEffect(() => {
    if (!param) { if (brand) applyBrand(brand); return; }
    (supabase as any).rpc("get_public_firm_login", { _slug_or_domain: param }).then(({ data }: any) => {
      const b = cleanBrand(data);
      if (b) { setBrand(b); rememberBrand(b); applyBrand(b); }
    });
  }, [param]); // eslint-disable-line react-hooks/exhaustive-deps
  return brand;
}
