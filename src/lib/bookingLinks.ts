// Dec 30 2026 (Niko): the link a firm shares for its booking page. When the slug has a branded preview page
// (src/data/bookingPreviews.json → public/b/<slug>.html, made by scripts/bookingPreviews.ts) the shared link is that page,
// so texts and emails preview with the firm's name and logo; it forwards to /meet/<slug> at once.
import previews from "@/data/bookingPreviews.json";

const HAS = new Set((previews as { slug: string }[]).map((p) => p.slug));

export function firmBookingLink(origin: string, slug: string | null | undefined, kind?: "meeting" | "firm" | "candidate"): string {
  if (!slug) return "";
  const q = kind === "meeting" ? "?kind=meeting" : kind === "firm" ? "?as=firm" : kind === "candidate" ? "?as=candidate" : "";
  return HAS.has(slug) ? `${origin}/b/${slug}.html${q}` : `${origin}/meet/${slug}${q}`;
}
export const hasBrandedPreview = (slug: string) => HAS.has(slug);
