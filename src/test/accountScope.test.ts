import { describe, it, expect, afterEach } from "vitest";
import { scopedFrom, setAccountScope, scopePath, rewriteUrl, stubQuery, VIEW_ONLY_MESSAGE, NOT_READY_MESSAGE, type AccountScope } from "@/lib/accountScope";

const FIRM = "f0000000-0000-4000-8000-000000000001";
const scope: AccountScope = { clientId: FIRM, name: "Cedar Point", firmType: "ria", steps: [1, 2, 3], readOnly: true };

/** Records the calls a real query builder receives. */
function fakeBuilder() {
  const calls: any[] = [];
  const b: any = new Proxy({}, { get: (_t, p) => (...a: any[]) => { calls.push([p, ...a]); return b; } });
  return { b, calls };
}

afterEach(() => setAccountScope(null));

describe("scopedFrom", () => {
  it("filters reads on tables with client_id to the firm", () => {
    const { b, calls } = fakeBuilder();
    scopedFrom(scope, "nl_bdr_leads", () => b).select("id");
    expect(calls).toEqual([["select", "id"], ["eq", "client_id", FIRM]]);
  });

  it("limits the clients table to the firm itself", () => {
    const { b, calls } = fakeBuilder();
    scopedFrom(scope, "clients", () => b).select("*");
    expect(calls[1]).toEqual(["eq", "id", FIRM]);
  });

  it("returns nothing from tables without client_id, without touching the database", async () => {
    let touched = false;
    const q = scopedFrom(scope, "nl_bdr_dial_log", () => { touched = true; return {}; });
    const r = await q.select("*").eq("x", 1).order("y").limit(5);
    expect(touched).toBe(false);
    expect(r.data).toEqual([]);
    expect((await q.select("*").maybeSingle()).data).toBeNull();
    expect((await q.insert({ a: 1 })).error?.message).toBe(NOT_READY_MESSAGE);
  });

  it("blocks writes while view-only", async () => {
    const { b, calls } = fakeBuilder();
    const q = scopedFrom(scope, "nl_bdr_leads", () => b);
    expect((await q.insert({ a: 1 })).error?.message).toBe(VIEW_ONLY_MESSAGE);
    expect((await q.update({ a: 1 }).eq("id", 1)).error?.message).toBe(VIEW_ONLY_MESSAGE);
    expect((await q.delete().eq("id", 1)).error?.message).toBe(VIEW_ONLY_MESSAGE);
    expect(calls).toEqual([]);
  });

  it("stamps and filters writes once writable", () => {
    const { b, calls } = fakeBuilder();
    const q = scopedFrom({ ...scope, readOnly: false }, "nl_bdr_leads", () => b);
    q.insert([{ a: 1 }]);
    q.update({ a: 2 });
    expect(calls[0]).toEqual(["insert", [{ a: 1, client_id: FIRM }], undefined]);
    expect(calls.slice(1)).toEqual([["update", { a: 2 }, undefined], ["eq", "client_id", FIRM]]);
  });

  it("never lets a firm create or delete client records", async () => {
    const { b } = fakeBuilder();
    const q = scopedFrom({ ...scope, readOnly: false }, "clients", () => b);
    expect((await q.insert({ business_name: "x" })).error?.message).toBe(VIEW_ONLY_MESSAGE);
    expect((await q.delete()).error?.message).toBe(VIEW_ONLY_MESSAGE);
  });
});

describe("links", () => {
  it("map /admin to /firm only inside a firm", () => {
    expect(scopePath("/admin/deals/1")).toBe("/admin/deals/1");
    expect(rewriteUrl("/admin/x")).toBe("/admin/x");
    setAccountScope(scope);
    expect(scopePath("/admin")).toBe("/firm");
    expect(scopePath("/admin/deals/1")).toBe("/firm/deals/1");
    expect(scopePath("/administrator")).toBe("/administrator");
    expect(rewriteUrl("/admin/statistics?tab=a#b")).toBe("/firm/statistics?tab=a#b");
    expect(rewriteUrl("/dashboard")).toBe("/dashboard");
    expect(rewriteUrl("https://example.com/admin")).toBe("https://example.com/admin");
  });
});

describe("stubQuery", () => {
  it("resolves the fixed result through any chain", async () => {
    const r = await stubQuery({ data: [1], error: null, count: 0, status: 200, statusText: "OK" }).select().in("a", []).range(0, 9);
    expect(r.data).toEqual([1]);
  });
});
