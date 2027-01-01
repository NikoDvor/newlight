import { describe, it, expect, afterEach } from "vitest";
import { firmFilters, firmFunctionBody, scopedFrom, setAccountScope, scopePath, rewriteUrl, stubQuery, firmSelect, VIEW_ONLY_MESSAGE, NOT_READY_MESSAGE, NEWLIGHT_RUNS_IT, NOT_SAVABLE_MESSAGE, type AccountScope } from "@/lib/accountScope";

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
  it("reads NewLight's sales tables from the firm's own copies, filtered to the firm", () => {
    const { b, calls } = fakeBuilder();
    let used = "";
    scopedFrom(scope, "nl_bdr_leads", (n) => { used = n; return b; }).select("id");
    expect(used).toBe("firm_nl_bdr_leads");
    expect(calls).toEqual([["select", "id", undefined], ["eq", "client_id", FIRM]]);
  });

  it("filters other client tables to the firm without renaming", () => {
    const { b, calls } = fakeBuilder();
    let used = "";
    scopedFrom(scope, "crm_contacts", (n) => { used = n; return b; }).select("*");
    expect(used).toBe("crm_contacts");
    expect(calls[1]).toEqual(["eq", "client_id", FIRM]);
  });

  it("renames joins inside a select to the copies", () => {
    expect(firmSelect("*, lead:nl_bdr_leads(id, business_name)")).toBe("*, lead:firm_nl_bdr_leads(id, business_name)");
    expect(firmSelect("*, next_event:bdr_calendar_events!bdr_meeting_outcomes_next_event_id_fkey(id)"))
      .toBe("*, next_event:firm_bdr_calendar_events!firm_bdr_meeting_outcomes_next_event_id_fkey(id)");
    expect(firmSelect("*, crm_contacts(full_name), crm_deals(deal_name)")).toBe("*, crm_contacts(full_name), firm_crm_deals(deal_name)");
    expect(firmSelect("id, crm_deal_id, nl_bdr_leads_count")).toBe("id, crm_deal_id, nl_bdr_leads_count");
  });

  it("limits the clients table to the firm itself", () => {
    const { b, calls } = fakeBuilder();
    scopedFrom(scope, "clients", () => b).select("*");
    expect(calls[1]).toEqual(["eq", "id", FIRM]);
  });

  it("returns nothing from tables without client_id, without touching the database", async () => {
    let touched = false;
    const q = scopedFrom(scope, "nl_text_leads", () => { touched = true; return {}; });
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

  it("keeps shared client tables read-only even when the firm can save", async () => {
    const { b, calls } = fakeBuilder();
    const q = scopedFrom({ ...scope, readOnly: false }, "crm_contacts", () => b);
    expect((await q.insert({ a: 1 })).error?.message).toBe(NOT_SAVABLE_MESSAGE);
    expect(calls).toEqual([]);
  });

  it("stamps and filters writes on the copies once writable", () => {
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
    expect((await q.insert({ business_name: "x" })).error?.message).toBe(NOT_SAVABLE_MESSAGE);
    expect((await q.delete()).error?.message).toBe(NOT_SAVABLE_MESSAGE);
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
    expect(scopePath("/employee")).toBe("/firm/my");
    expect(scopePath("/employee/generic")).toBe("/firm/my");
    expect(scopePath("/employee/dialer")).toBe("/firm/my/dialer");
    expect(rewriteUrl("/employee/leads?x=1")).toBe("/firm/my/leads?x=1");
    expect(rewriteUrl("https://example.com/admin")).toBe("https://example.com/admin");
  });
});

describe("stubQuery", () => {
  it("resolves the fixed result through any chain", async () => {
    const r = await stubQuery({ data: [1], error: null, count: 0, status: 200, statusText: "OK" }).select().in("a", []).range(0, 9);
    expect(r.data).toEqual([1]);
  });
});

describe("firm edge functions", () => {
  it("only invites the firm's own people, always into the firm", () => {
    expect(firmFunctionBody(scope, "invite-user", { email: "a@b.c", role: "client_team", client_id: "other" })).toEqual({ email: "a@b.c", role: "client_team", client_id: FIRM });
    expect(firmFunctionBody(scope, "invite-user", { email: "a@b.c", role: "admin" })).toBeNull();
    expect(firmFunctionBody(scope, "nl-billing", { action: "client_plan", client_id: "other" })).toEqual({ action: "client_plan", client_id: FIRM });
    expect(firmFunctionBody(scope, "nl-billing", { action: "waive" })).toBeNull();
    expect(firmFunctionBody(scope, "nl-billing", { action: "run" })).toBeNull();
    expect(firmFunctionBody(scope, "invite-user", { email: "a@b.c", role: "marketing_staff" })).toBeNull();
    expect(firmFunctionBody(scope, "invite-user", { email: "a@b.c", role: "client_team", replace_roles: true })).toBeNull();
    expect(firmFunctionBody(scope, "nl-billing", {})).toBeNull();
  });
});

describe("installAccountScope on a real supabase-js client", () => {
  it("adds the firm to invites and blocks other edge functions on every functions read", async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const { installAccountScope } = await import("@/lib/accountScope");
    const sent: { url: string; body: any }[] = [];
    const fetchSpy = async (url: any, init: any) => { sent.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null }); return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }); };
    const c: any = createClient("https://x.supabase.co", "anon", { global: { fetch: fetchSpy as any }, auth: { persistSession: false } });
    installAccountScope(c);
    setAccountScope(scope);
    await c.functions.invoke("invite-user", { body: { email: "a@b.c", role: "client_team" } });
    const blocked = await c.functions.invoke("nl-billing", { body: {} });
    setAccountScope(null);
    await c.functions.invoke("nl-billing", { body: {} });
    expect(sent.map((x) => x.url.split("/").pop())).toEqual(["invite-user", "nl-billing"]);
    expect(sent[0].body.client_id).toBe(FIRM);
    expect(blocked.error?.message).toBe(NEWLIGHT_RUNS_IT);
  });

  it("turns NewLight's own-row filters into the firm's rows", () => {
    const calls: unknown[][] = [];
    const b: any = { is: (...a: unknown[]) => (calls.push(["is", ...a]), b), or: (...a: unknown[]) => (calls.push(["or", ...a]), b) };
    firmFilters(b, FIRM);
    b.is("client_id", null).is("released_at", null).or("client_id.is.null,related_type.eq.bdr_lead");
    expect(calls).toEqual([["is", "released_at", null], ["or", `client_id.eq.${FIRM},related_type.eq.bdr_lead`, undefined]]);
  });
  it("firm edge functions are allowed inside a firm, with the firm's id", async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const { installAccountScope } = await import("@/lib/accountScope");
    const sent: { url: string; body: any }[] = [];
    const fetchSpy = async (url: any, init: any) => { sent.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null }); return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }); };
    const c: any = createClient("https://x.supabase.co", "anon", { global: { fetch: fetchSpy as any }, auth: { persistSession: false } });
    installAccountScope(c);
    setAccountScope(scope);
    for (const f of ["firm-two-step", "voice-call", "practice-bot"]) await c.functions.invoke(f, { body: { action: "x" } });
    const blocked = await c.functions.invoke("client-report-send", { body: {} });
    setAccountScope(null);
    expect(sent.map((x) => x.url.split("/").pop())).toEqual(["firm-two-step", "voice-call", "practice-bot"]);
    expect(sent.every((x) => x.body.client_id === FIRM)).toBe(true);
    expect(blocked.error?.message).toBe(NEWLIGHT_RUNS_IT);
  });

  it("firm functions reach the database inside a firm (Dec 26 2026 audit)", async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const { installAccountScope } = await import("@/lib/accountScope");
    const sent: { url: string; body: any }[] = [];
    const fetchSpy = async (url: any, init: any) => { sent.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null }); return new Response("null", { status: 200, headers: { "Content-Type": "application/json" } }); };
    const c: any = createClient("https://x.supabase.co", "anon", { global: { fetch: fetchSpy as any }, auth: { persistSession: false } });
    installAccountScope(c);
    setAccountScope(scope);
    await c.rpc("firm_transfer_owner", { p_to_member: "m1", p_client_id: "someone-else" });
    await c.rpc("firm_member_handoff", { p_member_id: "m1", p_to_user: "u2" });
    await c.rpc("get_public_firm_login", { _slug_or_domain: FIRM });
    await c.rpc("nl_text_send", { x: 1 });
    setAccountScope(null);
    const names = sent.map((x) => x.url.split("/").pop());
    expect(names).toEqual(["firm_transfer_owner", "firm_member_handoff", "get_public_firm_login"]);
    expect(sent[0].body.p_client_id).toBe(FIRM); // forced to the open firm
    expect(sent[1].body).toEqual({ p_member_id: "m1", p_to_user: "u2" }); // untouched
  });
});

import { adminFrom } from "@/lib/accountScope";
describe("demo workspace stays out of admin numbers (Jan 1 2027)", () => {
  it("adds an is-distinct filter to admin reads of demo-held tables only", () => {
    const calls: any[] = [];
    const builder = () => { const b: any = { filter: (...a: any[]) => { calls.push(a); return b; } }; return b; };
    const real = (t: string) => ({ t, select: () => builder() });
    const old = window.location.pathname;
    window.history.pushState({}, "", "/admin/sales");
    adminFrom("crm_deals", real).select("id");
    adminFrom("nl_bdr_leads", real).select("id");
    window.history.pushState({}, "", "/dashboard");
    adminFrom("crm_deals", real).select("id");
    window.history.pushState({}, "", old);
    expect(calls).toEqual([["client_id", "isdistinct", "6e1a0c00-0000-4000-8000-00000000a001"]]);
  });
});
