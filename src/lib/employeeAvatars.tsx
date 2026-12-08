import { supabase } from "@/integrations/supabase/client";

/**
 * Salesman profile photos (private bucket "employee-avatars", files at {user_id}/...).
 * employee_profiles.avatar_url stores the storage PATH; pages show a 1-hour signed URL.
 * No photo → initials (Dec 8 2026 decision).
 */
const BUCKET = "employee-avatars";
const cache = new Map<string, { url: string; exp: number }>();

export function initials(name: string | null | undefined) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return ((parts[0][0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export async function avatarUrls(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const now = Date.now();
  const out: Record<string, string> = {};
  const need = Array.from(new Set(paths.filter(Boolean) as string[])).filter((p) => {
    const c = cache.get(p);
    if (c && c.exp > now) { out[p] = c.url; return false; }
    return true;
  });
  if (need.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(need, 3600);
    (data || []).forEach((d: any) => {
      if (d.signedUrl && d.path) { cache.set(d.path, { url: d.signedUrl, exp: now + 50 * 60_000 }); out[d.path] = d.signedUrl; }
    });
  }
  return out;
}

/** Upload a photo for a user. Own photo → set_my_avatar; an admin setting someone else's → direct update. */
export async function uploadAvatar(userId: string, file: File, self: boolean): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use a JPG, PNG or WebP image.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Photos can be up to 5 MB.");
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw error;
  const db = supabase as any;
  const res = self
    ? await db.rpc("set_my_avatar", { _url: path })
    : await db.from("employee_profiles").update({ avatar_url: path }).eq("user_id", userId);
  if (res.error) throw res.error;
  return path;
}

export function Avatar({ name, url, size = 32 }: { name: string; url?: string | null; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.38)) };
  return url
    ? <img src={url} alt={name} className="rounded-full object-cover shrink-0 border border-white/15" style={style} />
    : <span className="rounded-full shrink-0 flex items-center justify-center font-semibold text-white bg-gradient-to-br from-[hsl(211,90%,45%)] to-[hsl(268,70%,50%)] border border-white/15" style={style}>{initials(name)}</span>;
}
