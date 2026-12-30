import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TwoStepScreen } from "@/components/firm/FirmTwoStep";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));

beforeEach(() => {
  invoke.mockReset(); localStorage.clear(); sessionStorage.clear();
  localStorage.setItem("nl-2step-sent:staff", JSON.stringify({ at: Date.now(), to: "your inbox" }));
});
afterEach(cleanup);

describe("two-step screen recovery", () => {
  it("stops checking after a connection failure and leaves recovery available", async () => {
    invoke.mockRejectedValue(new Error("offline"));
    render(<TwoStepScreen staff clientId={null} method="email" onDone={vi.fn()} onSignOut={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("6-digit code"), { target: { value: "123456" } });
    await screen.findByText("Couldn't check the code. Try again.");
    expect(screen.getByLabelText("6-digit code")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Send a new code" })).not.toBeDisabled();
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("checks only once when autofill and Enter submit together, and never checks again after success", async () => {
    let resolve!: (value: any) => void;
    invoke.mockReturnValue(new Promise((r) => { resolve = r; }));
    const onDone = vi.fn();
    render(<TwoStepScreen staff clientId={null} method="email" onDone={onDone} onSignOut={vi.fn()} />);
    const input = screen.getByLabelText("6-digit code");
    fireEvent.change(input, { target: { value: "123456" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(invoke).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ data: { ok: true, verified: true }, error: null }));
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.keyDown(input, { key: "Enter" });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("shows the real expiry response, clears stale state, and lets the same digits be retried after resending", async () => {
    const expired = "That code has expired. Send a new one.";
    invoke.mockResolvedValueOnce({ data: null, error: { context: { clone: () => ({ json: async () => ({ error: expired }) }) } } });
    const onDone = vi.fn();
    render(<TwoStepScreen staff clientId={null} method="email" onDone={onDone} onSignOut={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("6-digit code"), { target: { value: "123456" } });
    await screen.findByText(expired);
    expect(screen.getByLabelText("6-digit code")).toHaveValue("");
    expect(localStorage.getItem("nl-2step-sent:staff")).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    invoke.mockResolvedValueOnce({ data: { ok: true, sent_to: "your inbox" }, error: null });
    fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue" })).not.toBeDisabled());
    invoke.mockResolvedValueOnce({ data: { ok: true, verified: true }, error: null });
    fireEvent.change(screen.getByLabelText("6-digit code"), { target: { value: "123456" } });
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(invoke).toHaveBeenCalledTimes(3);
  });
});