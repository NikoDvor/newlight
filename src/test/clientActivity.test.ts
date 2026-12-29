import { describe, expect, it } from "vitest";
import { describe as say, timeline, timelineCsv } from "@/lib/clientActivity";

const row = (o: any) => ({ changed_at: "2026-12-20T10:00:00Z", row_id: "r", changed_by: null, before: null, after: null, ...o });

describe("client activity", () => {
  it("content proposed, then approved, then published", () => {
    expect(say(row({ table_name: "svc_records", action: "insert", after: { title: "Jan newsletter", status: "pending" } })).text).toBe('Content "Jan newsletter" proposed (pending)');
    const up = say(row({ table_name: "svc_records", action: "update", before: { title: "Jan newsletter", status: "approved" }, after: { title: "Jan newsletter", status: "published" } }));
    expect(up.text).toBe('Content "Jan newsletter": status approved → published');
    expect(up.cat).toBe("content");
  });
  it("website edits list what changed, quiet fields ignored", () => {
    const w = say(row({ table_name: "website_pages", action: "update", before: { page_name: "Home", seo_title: "A", updated_at: "x" }, after: { page_name: "Home", seo_title: "B", updated_at: "y" } }));
    expect(w.text).toBe('Website page "Home" edited (SEO title)');
    expect(w.cat).toBe("website");
  });
  it("ad budget change and who did it", () => {
    const a = say(row({ table_name: "ad_campaigns", action: "update", changed_by: "u1", before: { campaign_name: "Retirees", budget: 500 }, after: { campaign_name: "Retirees", budget: 800 } }), { u1: "Jordan" });
    expect(a.text).toBe('Ad campaign "Retirees": budget 500 → 800');
    expect(a.who).toBe("Jordan");
    expect(say(row({ table_name: "ad_campaigns", action: "insert", changed_by: "x", after: {} })).who).toBe("NewLight staff");
  });
  it("merges sign-ins, leads and messages newest first; CSV escapes", () => {
    const t = timeline([row({ table_name: "firm_dnc", action: "insert", after: { phone: "555" } })], {
      logins: [{ signed_in_at: "2026-12-21T09:00:00Z", user_id: "u1" }],
      intake: [{ received_at: "2026-12-19T09:00:00Z", vendor: "Zapier" }],
      messages: [{ created_at: "2026-12-22T09:00:00Z", channel: "email", subject: "Hi, there" }],
    }, { u1: "Ann" });
    expect(t.map((i) => i.text)).toEqual(["Email sent: Hi, there", "Ann signed in", 'Do Not Call list "555" added', "New lead arrived from Zapier"]);
    expect(timelineCsv(t).split("\n")[1]).toContain('"Email sent: Hi, there"');
  });
  it("NewLight staff visits read as support access", () => {
    const t = timeline([], { logins: [{ signed_in_at: "2026-12-21T09:00:00Z", user_id: "s1" }], staff: new Set(["s1"]) }, { s1: "Jordan" });
    expect(t[0].text).toBe("Jordan opened the account (support access)");
    expect(t[0].cat).toBe("account");
  });
  it("full data export reads plainly", () => {
    expect(say(row({ table_name: "data_export", action: "export", after: { tables: 40, rows: 1234 } })).text).toBe("Downloaded all their data (40 tables, 1,234 rows)");
  });
});
