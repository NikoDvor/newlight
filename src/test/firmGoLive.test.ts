import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { BUSINESS_HOURS, NOT_A_FIRM, activationQueue, type QueueClient, type QueueDeal } from "@/lib/firmGoLive";

const c = (id: string, p: Partial<QueueClient> = {}): QueueClient => ({ id, business_name: id.toUpperCase(), status: "active", is_demo: false, firm_type: null, owner_name: null, ...p });
const d = (id: string, client: string, p: Partial<QueueDeal> = {}): QueueDeal => ({ id, provisioned_client_id: client, paid_signed_at: "2026-12-10T00:00:00Z", pay_sign_status: "paid_signed", fully_activated_at: null, package: "growth", ...p });

describe("Activation Meeting (4) activation queue", () => {
  it("lists paid and signed clients that aren't live yet, newest first", () => {
    const q = activationQueue([d("d1", "a", { paid_signed_at: "2026-12-01T00:00:00Z" }), d("d2", "b")], [c("a"), c("b")]);
    expect(q.map((x) => x.clientId)).toEqual(["b", "a"]);
    expect(q[0]).toMatchObject({ kind: "won", dealId: "d2", pkg: "growth" });
  });
  it("leaves out live, unpaid, demo, archived and NewLight's own records", () => {
    const q = activationQueue(
      [d("1", "live", { fully_activated_at: "2026-12-12T00:00:00Z" }), d("2", "unpaid", { paid_signed_at: null, pay_sign_status: "sent" }), d("3", "demo"), d("4", "gone"), d("5", NOT_A_FIRM[0])],
      [c("live", { firm_type: "ria" }), c("unpaid", { firm_type: "ria" }), c("demo", { is_demo: true }), c("gone", { status: "archived" }), c(NOT_A_FIRM[0])],
    );
    expect(q).toEqual([]);
  });
  it("adds real records with no paid deal and no firm type after the won ones", () => {
    const q = activationQueue([d("d1", "won")], [c("won"), c("squarely", { status: "provisioning" }), c("done", { firm_type: "ria" })]);
    expect(q.map((x) => [x.clientId, x.kind])).toEqual([["won", "won"], ["squarely", "other"]]);
  });
  it("never lists a Discovery Meeting (1) prospect workspace or a client whose deal isn't paid yet", () => {
    const q = activationQueue([d("d1", "pipeline", { paid_signed_at: null, pay_sign_status: null })], [c("prospect", { provisional_profile: "consultative_sales" }), c("pipeline")]);
    expect(q).toEqual([]);
  });
  it("uses only the newest deal for a client", () => {
    const q = activationQueue([d("old", "a", { paid_signed_at: "2026-11-01T00:00:00Z" }), d("new", "a", { fully_activated_at: "2026-12-12T00:00:00Z" })], [c("a", { firm_type: "ria" })]);
    expect(q).toEqual([]);
  });
  it("new calendars open 24/7 (Dec 29 2026)", () => {
    expect(BUSINESS_HOURS.mon).toEqual({ enabled: true, start: "00:00", end: "23:59" });
    expect(BUSINESS_HOURS.sun).toEqual({ enabled: true, start: "00:00", end: "23:59" });
  });
  it("lists a paid prospect's Discovery Meeting (1) demo account (it becomes theirs), but never an unpaid one or a plain demo", () => {
    const q = activationQueue(
      [d("d1", "pd", { paid_signed_at: "2026-12-16T00:00:00Z" }), d("d2", "unpaid", { paid_signed_at: null, pay_sign_status: null })],
      [c("pd", { is_demo: true, onboarding_stage: "prospect_demo", firm_type: "ria" }), c("unpaid", { is_demo: true, onboarding_stage: "prospect_demo" }), c("plain", { is_demo: true })],
    );
    expect(q.map((r) => [r.clientId, r.demo])).toEqual([["pd", true]]);
  });
});
