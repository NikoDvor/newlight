// Dec 28 2026 (Niko): every password the app sets needs at least 8 characters, at least one number and at least one
// special character (anything that isn't a letter or a number, e.g. ! @ # $ %). One rule for the screens
// (src/lib/passwordRules.ts re-exports it) and the server functions that set passwords. Tested in
// src/test/passwordRules.test.ts.
export const PASSWORD_HINT = "At least 8 characters, with at least one number and one special character (like ! @ # $).";

export function passwordChecks(pw: string) {
  const s = String(pw || "");
  return [
    { key: "length", label: "At least 8 characters", ok: s.length >= 8 },
    { key: "number", label: "At least one number", ok: /\d/.test(s) },
    { key: "special", label: "At least one special character (! @ # $ …)", ok: /[^A-Za-z0-9\s]/.test(s) },
  ];
}

/** null when the password is fine, otherwise what's missing. */
export function passwordProblem(pw: string): string | null {
  const missing = passwordChecks(pw).filter((c) => !c.ok);
  if (!missing.length) return null;
  const words = missing.map((c) => ({ length: "at least 8 characters", number: "a number", special: "a special character (like ! @ # $)" } as Record<string, string>)[c.key]);
  const list = words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : words[0];
  return `Password needs ${list}.`;
}
