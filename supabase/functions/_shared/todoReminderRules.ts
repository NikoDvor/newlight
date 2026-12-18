// Copy of nextRemindAt in src/lib/todos.ts (Dec 18 2026); keep the two identical. Pure; tested in src/test/todos.test.ts.
export type Recur = "daily" | "weekly" | "monthly";
export function nextRemindAt(remindAt: string, recur: Recur | null | undefined, now: Date): string | null {
  const t = new Date(remindAt);
  if (!recur) return t > now ? t.toISOString() : null;
  let guard = 0;
  while (t <= now && guard++ < 1000) {
    if (recur === "daily") t.setUTCDate(t.getUTCDate() + 1);
    else if (recur === "weekly") t.setUTCDate(t.getUTCDate() + 7);
    else t.setUTCMonth(t.getUTCMonth() + 1);
  }
  return t.toISOString();
}
