// White label (Dec 26 2026): the firm's logo, or its name in its color when there's no logo.
import { safeHex, type FirmBrand } from "@/lib/firmBrand";
export function FirmMark({ brand, className = "h-14" }: { brand: FirmBrand; className?: string }) {
  if (brand.logo) return <img src={brand.logo} alt={brand.name} className={`${className} w-auto max-w-[240px] object-contain`} />;
  return <span className="text-2xl font-bold tracking-tight" style={{ color: safeHex(brand.color, "#ffffff") }}>{brand.name}</span>;
}
