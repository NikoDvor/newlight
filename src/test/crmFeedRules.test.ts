import { describe, expect, it } from "vitest";
import { directLink, feedRows, feedUrlOk } from "../../supabase/functions/_shared/crmFeedRules";

describe("scheduled CRM import", () => {
  it("accepts only public https links", () => {
    expect(feedUrlOk("https://docs.google.com/spreadsheets/d/e/x/pub?output=csv")).toContain("docs.google.com");
    expect(feedUrlOk("http://example.com/a.csv")).toBeNull();
    expect(feedUrlOk("https://127.0.0.1/a.csv")).toBeNull();
    expect(feedUrlOk("https://server.local/a.csv")).toBeNull();
    expect(feedUrlOk("https://irvrmkshjcyabjubihmp.supabase.co/x")).toBeNull();
  });
  it("turns share links into downloads", () => {
    expect(directLink("https://www.dropbox.com/s/abc/book.csv?dl=0")).toContain("dl=1");
    expect(directLink("https://drive.google.com/file/d/AbC_1/view?usp=sharing")).toBe("https://drive.google.com/uc?export=download&id=AbC_1");
  });
  it("maps rows, never takes birth dates, and skips nameless rows", () => {
    const csv = "Household Name,Email,Birthday,AUM,Contact ID\nLee Family,LEE@x.com,1960-01-01,\"$1,200,000\",R1\n,nobody@x.com,,,\n";
    const r = feedRows(csv);
    expect(r.rows).toEqual([{ name: "Lee Family", email: "lee@x.com", phone: null, city: null, state: null, status: "prospect", value_amount: 1200000, external_id: "R1", notes: null }]);
    expect(r.skipped).toBe(1);
  });
});
