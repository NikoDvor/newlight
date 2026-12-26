// The firm brand for an email or text (Dec 26 2026, white label). A firm's people (client_owner / client_team) and
// a firm's own prospects get the firm's name, logo and color; NewLight's own people get null (NewLight's look).
import type { EmailBrand } from "./emailBrand.ts";

export interface FirmEmailBrand extends EmailBrand { firm_id: string; slug: string | null; domain: string | null }

export async function brandForClient(db: any, clientId: string | null | undefined): Promise<FirmEmailBrand | null> {
  if (!clientId) return null;
  const { data } = await db.rpc("get_public_firm_login", { _slug_or_domain: clientId });
  if (!data?.firm_id) return null;
  return { firm_id: data.firm_id, slug: data.slug || null, domain: data.domain || null, name: String(data.name || "Your firm"), logo: data.logo || null, color: data.color || null };
}

/** The firm a login belongs to (first firm role), or null for NewLight staff / no firm. */
export async function brandForUser(db: any, userId: string | null | undefined): Promise<FirmEmailBrand | null> {
  if (!userId) return null;
  const { data: roles } = await db.from("user_roles").select("role, client_id").eq("user_id", userId);
  const list = (roles || []) as { role: string; client_id: string | null }[];
  if (list.some((r) => ["admin", "operator", "marketing_staff", "support_staff"].includes(String(r.role)))) return null;
  const firm = list.find((r) => r.client_id && ["client_owner", "client_team"].includes(String(r.role)));
  return brandForClient(db, firm?.client_id);
}
