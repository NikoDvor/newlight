// Dec 22 2026: one place that decides where AI calls go, so the app can leave Lovable.
// - AI_BASE_URL + AI_API_KEY set (any OpenAI-compatible service, e.g. OpenRouter https://openrouter.ai/api/v1,
//   whose model names match the "google/gemini-2.5-flash" style used here) → calls go there.
// - Otherwise → Lovable's AI gateway with LOVABLE_API_KEY (how it works today).
// AI_MODEL, when set, replaces every model name (for a provider with different names).
const LOVABLE_AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

export function aiUrl(): string {
  const base = (Deno.env.get("AI_BASE_URL") || "").trim().replace(/\/+$/, "");
  return base ? `${base}/chat/completions` : LOVABLE_AI_URL;
}

export function aiKey(): string {
  return Deno.env.get("AI_BASE_URL") ? (Deno.env.get("AI_API_KEY") || "") : (Deno.env.get("LOVABLE_API_KEY") || "");
}

export function aiModel(model: string): string {
  return (Deno.env.get("AI_MODEL") || "").trim() || model;
}
