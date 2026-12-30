// Dec 29 2026 (Niko): the sign-in system refuses passwords found in known data breaches ("Password is known to be
// weak…") only when the form is submitted. This checks the same public list (Have I Been Pwned's range API) while
// the person types, so the checklist shows it first. k-anonymity: only the first 5 characters of the password's
// SHA-1 leave the browser; the password itself never does. Network failure = unknown (the server still checks).
const cache = new Map<string, boolean>();

export async function sha1Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** True when the range response lists this hash suffix with a count above zero (padding rows have count 0). */
export function rangeHasSuffix(body: string, suffix: string): boolean {
  const want = suffix.toUpperCase();
  return body.split(/\r?\n/).some((line) => {
    const [suf, count] = line.trim().split(":");
    return suf?.toUpperCase() === want && Number(count) > 0;
  });
}

/** true = found in breaches, false = not found, null = couldn't check. */
export async function isLeakedPassword(pw: string, fetcher: typeof fetch = fetch): Promise<boolean | null> {
  if (!pw) return null;
  const h = await sha1Hex(pw);
  if (cache.has(h)) return cache.get(h)!;
  try {
    const res = await fetcher(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { headers: { "Add-Padding": "true" } });
    if (!res.ok) return null;
    const hit = rangeHasSuffix(await res.text(), h.slice(5));
    cache.set(h, hit);
    return hit;
  } catch { return null; }
}

export const LEAKED_MESSAGE = "This password has shown up in a data breach, so it's easy to guess. Please pick a different one.";
