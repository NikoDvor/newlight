export const RECOVERY_QUESTIONS: { key: string; label: string }[] = [
  { key: "favorite_color", label: "Favorite color" },
  { key: "first_pet", label: "First pet" },
  { key: "childhood_nickname", label: "Childhood nickname" },
  { key: "celebrity_crush", label: "Celebrity crush" },
  { key: "favorite_number", label: "Favorite number" },
  { key: "favorite_movie", label: "Favorite movie" },
  { key: "favorite_food", label: "Favorite food" },
];
export const questionLabel = (key?: string | null) => RECOVERY_QUESTIONS.find((q) => q.key === key)?.label ?? "Security question";

export const SUPPORT_EMAIL = "team@newlightgen.com";
export const SUPPORT_PHONE_DISPLAY = "805-836-3557";
export const SUPPORT_PHONE_TEL = "+18058363557";
