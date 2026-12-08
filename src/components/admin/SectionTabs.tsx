import { Link, useLocation } from "react-router-dom";
import { pageMatches, sectionFor } from "@/lib/adminSections";

/**
 * The sub-pages of the current admin page, as tabs along the top (Dec 8 2026: the sidebar is 4 pages,
 * no drop-downs). Shown only when the page has more than one sub-page.
 */
export function SectionTabs() {
  const { pathname } = useLocation();
  const hit = sectionFor(pathname);
  if (!hit || hit.section.pages.length < 2) return null;
  return (
    <nav aria-label={`${hit.section.title} pages`} className="mb-5 -mt-1 overflow-x-auto">
      <div className="inline-flex gap-1 rounded-xl p-1 bg-white/[0.04] border border-white/10 min-w-max">
        {hit.section.pages.map((p) => {
          const active = pageMatches(p.url, pathname) && hit.page.url === p.url;
          return (
            <Link key={p.url} to={p.url} title={p.description}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${active ? "bg-[hsla(211,96%,60%,.2)] text-white" : "text-white/55 hover:text-white hover:bg-white/[0.05]"}`}>
              <p.icon className="h-3.5 w-3.5" /> {p.title}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
