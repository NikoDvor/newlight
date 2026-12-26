// White label (Dec 26 2026): sign-in, setup and reset pages show the firm's look when the link carries ?firm=<slug>
// or the device last used a firm account, or the signed-in person (e.g. from an invite link) is on a firm's team.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { applyBrand, cleanBrand, rememberBrand, rememberedBrand, type FirmBrand } from "@/lib/firmBrand";

export function useFirmBrand(): FirmBrand | null {
  const param = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("firm") : null;
  const [brand, setBrand] = useState<FirmBrand | null>(() => (param ? null : rememberedBrand()));
  useEffect(() => {
    const load = (key: string) => (supabase as any).rpc("get_public_firm_login", { _slug_or_domain: key }).then(({ data }: any) => {
      const b = cleanBrand(data);
      if (b) { setBrand(b); rememberBrand(b); applyBrand(b); }
    });
    if (param) { load(param); return; }
    if (brand) { applyBrand(brand); return; }
    // A signed-in firm person (an invite link just signed them in): their own firm's look. Staff get none.
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: roles } = await supabase.from("user_roles").select("role, client_id").eq("user_id", data.user.id);
      const list = (roles || []) as any[];
      if (list.some((r) => ["admin", "operator", "marketing_staff", "support_staff"].includes(String(r.role)))) return;
      const firm = list.find((r) => r.client_id && ["client_owner", "client_team"].includes(String(r.role)));
      if (firm) load(firm.client_id);
    });
  }, [param]); // eslint-disable-line react-hooks/exhaustive-deps
  return brand;
}
