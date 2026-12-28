import { describe, it, expect } from "vitest";
import { passwordProblem, passwordChecks } from "@/lib/passwordRules";

describe("password rule", () => {
  it("accepts 8+ characters with a number and a special character", () => {
    expect(passwordProblem("Sunset#2027")).toBeNull();
    expect(passwordProblem("a1!aaaaa")).toBeNull();
  });
  it("says what's missing", () => {
    expect(passwordProblem("short1!")).toMatch(/8 characters/);
    expect(passwordProblem("NoNumber!")).toMatch(/a number/);
    expect(passwordProblem("NoSpecial12")).toMatch(/special/);
    expect(passwordProblem("")).toBe("Password needs at least 8 characters, a number and a special character (like ! @ # $).");
  });
  it("doesn't count a space as special", () => { expect(passwordChecks("abcd 1234")[2].ok).toBe(false); });
});
