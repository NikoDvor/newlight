// What Activation Meeting (4) starts a firm with, per firm type: templates, playbook and forms (Dec 17 2026).
// Snapshotted to supabase/functions/_shared/firmDemoContent.ts for edge functions (scripts/gen-firm-demo-content.ts);
// src/test/firmDemoContent.test.ts keeps the snapshot in step with these sources.
import { TEMPLATE_KINDS } from "@/lib/firmWorkspace";
import { formsFor, templatesFor } from "@/lib/firmActivation";
import { starterPlaybook } from "@/lib/firmPlaybook";
import type { FirmTypeKey } from "@/lib/subAccountPlan";

export const DEMO_CONTENT_TYPES: FirmTypeKey[] = ["ria", "advisor", "hybrid", "insurance", "recruiter"];

export function firmDemoContent() {
  return Object.fromEntries(DEMO_CONTENT_TYPES.map((t) => {
    const templates = templatesFor(t);
    return [t, {
      templates: Object.fromEntries(TEMPLATE_KINDS.map((k) => [k.k, templates[k.k].filter((x) => x.trim())])),
      playbook: starterPlaybook(t),
      forms: formsFor(t),
    }];
  }));
}
