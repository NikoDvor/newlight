// The Script button inside a firm account (Dec 23 2026, Niko): openings by firm type, the firm's own questions and
// objection answers (Training → Your process, firm_templates), voicemail, and a Front desk tab only when the rep has
// business leads. Rules: src/lib/firmScripts.ts (tested). NewLight's own Dialer keeps CallScript (gatekeeper / owner).
import { useEffect, useMemo, useState } from "react";
import { ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { defaultTemplate } from "@/lib/firmWorkspace";
import { firmScriptTabs, frontDeskNote } from "@/lib/firmScripts";

const db = supabase as any;

export function FirmCallScript({ hasBusinessLeads }: { hasBusinessLeads: boolean }) {
  const scope = getAccountScope();
  const ft = scope?.firmType || "ria";
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState<Record<string, string[]>>({});
  const [tab, setTab] = useState("inbound");
  useEffect(() => {
    if (!open || !scope?.clientId) return;
    db.from("firm_templates").select("kind, content").eq("client_id", scope.clientId).in("kind", ["booking_questions", "objections", "scripts"])
      .then(({ data }: any) => {
        const own: Record<string, string[]> = {};
        for (const r of data || []) if (Array.isArray(r.content) && r.content.length) own[r.kind] = r.content;
        setTpl(own);
      });
  }, [open, scope?.clientId]);
  const tabs = useMemo(() => firmScriptTabs(ft, {
    booking_questions: tpl.booking_questions || defaultTemplate(ft, "booking_questions"),
    objections: tpl.objections || defaultTemplate(ft, "objections"),
    scripts: tpl.scripts || defaultTemplate(ft, "scripts"),
  }, hasBusinessLeads), [ft, tpl, hasBusinessLeads]);
  const cur = tabs.find((t) => t.key === tab) || tabs[0];
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="text-white/80"><ScrollText className="h-4 w-4 mr-1" /> Script</Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader><SheetTitle>Call script</SheetTitle></SheetHeader>
          <div className="mt-3 flex flex-wrap gap-1 rounded-lg bg-white/[0.06] p-1">
            {tabs.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${cur.key === t.key ? "bg-[hsl(211,96%,56%)] text-white" : "text-white/60 hover:text-white"}`}>{t.label}</button>
            ))}
          </div>
          <ol className="mt-4 space-y-3">
            {cur.lines.map((l, i) => <li key={i} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-sm leading-relaxed text-white/85">{l}</li>)}
          </ol>
          {!hasBusinessLeads && <p className="mt-4 text-[11px] text-white/40">{frontDeskNote}</p>}
          <p className="mt-2 text-[11px] text-white/40">Questions and objection answers come from your firm's own process (Training). Your manager can change them there.</p>
        </SheetContent>
      </Sheet>
    </>
  );
}
