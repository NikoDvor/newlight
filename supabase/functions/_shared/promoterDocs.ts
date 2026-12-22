// Attorney paperwork for commission clients (Dec 18 2026, Niko).
// When the "Attorney paperwork" switch is ON (nl_contractor_settings key "commission_setup", paperwork_on + both texts),
// a commission client's service agreement also carries the Promoter Agreement and Promoter Disclosure, appended before
// the end of the document — so they're signed together, emailed with the signed copy, and kept in the Legal Vault.
// OFF = the regular service agreement, unchanged. Same rules as src/lib/commissionEligibility.ts (paperworkActive).
import { esc } from "./service-agreement-html.ts";

/** Recruiters (firm type 'recruiter' or a recruiting niche) never get the SEC promoter schedules. Mirrors needsPromoterDocs in src/lib/commissionEligibility.ts. */
export const needsPromoterDocs = (firmTypeOrNiche: string | null | undefined) => !/recruit|staffing|search firm/i.test(String(firmTypeOrNiche || ""));

export interface PromoterDocs { agreement: string; disclosure: string; attorney: string; approvedOn: string }

// deno-lint-ignore no-explicit-any
export async function loadPromoterDocs(sb: any): Promise<PromoterDocs | null> {
  try {
    const { data } = await sb.from("nl_contractor_settings").select("value").eq("key", "commission_setup").maybeSingle();
    const v = JSON.parse(data?.value || "{}");
    const a = String(v?.agreement_text || "").trim(), d = String(v?.disclosure_text || "").trim();
    if (!v?.paperwork_on || a.length < 40 || d.length < 40) return null;
    return { agreement: a, disclosure: d, attorney: String(v?.attorney_name || ""), approvedOn: String(v?.attorney_approved_on || "") };
  } catch { return null; }
}

const paras = (t: string, client: string, agency: string) =>
  t.replace(/\[Client\]/g, client).replace(/\[Agency\]/g, agency).split(/\n\s*\n/).map((p) => `<p>${esc(p.trim()).replace(/\n/g, "<br/>")}</p>`).join("\n  ");

export function promoterSchedulesHtml(docs: PromoterDocs, client: string, agency: string): string {
  return `
  <div class="promoter-docs" style="page-break-before:always">
  <h2>Schedule P — Promoter Agreement</h2>
  <p><em>This Schedule P is part of the Agreement and is signed with it. It is the written agreement required for a compensated promoter under Rule 206(4)-1 under the Investment Advisers Act of 1940.</em></p>
  ${paras(docs.agreement, client, agency)}
  <h2>Schedule D — Promoter Disclosure</h2>
  <p><em>This disclosure is provided to Client's prospective clients when Agency introduces them, and Client acknowledges it by signing the Agreement.</em></p>
  ${paras(docs.disclosure, client, agency)}
  </div>`;
}

/** Adds the schedules before the document's end. Commission agreements only; anything else is returned unchanged. */
export function withPromoterDocs(html: string, docs: PromoterDocs | null, isCommission: boolean, client: string, agency: string): string {
  if (!docs || !isCommission) return html;
  const block = promoterSchedulesHtml(docs, client, agency);
  const i = html.lastIndexOf("</div></body></html>");
  return i >= 0 ? html.slice(0, i) + block + html.slice(i) : html + block;
}
