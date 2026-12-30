/**
 * What people see for work the AI does (Dec 29 2026, Niko): "NewLight's AI", never "Claude".
 * The stored value stays nl_todos.source = 'claude' (filters, sorting, scheduled tasks and other code depend on it);
 * only the words on screen change. Inside a firm account the white-label watcher turns this into
 * "your marketing team's AI". Tested in src/test/aiName.test.ts.
 */
export const AI_NAME = "NewLight's AI";

/** Rewrites "Claude" / "Claude's" in a to-do's title or notes (items Claude wrote before this rule, or that slip through). */
export function aiWords(text: string): string;
export function aiWords(text: string | null | undefined): string | null | undefined;
export function aiWords(text: string | null | undefined) {
  if (!text || !/claude/i.test(text)) return text;
  return text
    .replace(/\bClaude['’]s\b/g, AI_NAME)
    .replace(/\bclaude['’]s\b/g, AI_NAME)
    .replace(/\bCLAUDE\b/g, AI_NAME)
    .replace(/\bClaude\b/g, AI_NAME)
    .replace(/\bclaude\b/g, AI_NAME);
}
