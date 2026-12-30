// Same rule as the server functions (supabase/functions/_shared/passwordRules.ts).
export * from "../../supabase/functions/_shared/passwordRules";
import { passwordProblem } from "../../supabase/functions/_shared/passwordRules";
import { isLeakedPassword, LEAKED_MESSAGE } from "./passwordLeak";

/** Dec 29 2026: the rules above plus the leaked-password list, checked before the form is sent. */
export async function passwordProblemFull(pw: string): Promise<string | null> {
  return passwordProblem(pw) || ((await isLeakedPassword(pw)) === true ? LEAKED_MESSAGE : null);
}
