// The Script button inside a firm account (Dec 23 2026, Niko): openings by firm type, the firm's own questions and
// objection answers (Training → Your process, firm_templates), voicemail, and a Front desk tab only when the rep has
// business leads. Rules: src/lib/firmScripts.ts (tested). NewLight's own Dialer keeps CallScript (gatekeeper / owner).
// Dec 30 2026 (Niko): owners and managers write their own script (firm_templates kind 'call_script'); "My script" opens
// first and each written tab replaces the starter lines. Dec 31 2026 (Niko): editing moved to Team → Training
// (CallScriptEditor below); the Dialer's Script button only shows the script.
import { useEffect, useMemo, useState } from "react";
import { Pencil, ScrollText } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { defaultTemplate } from "@/lib/firmWorkspace";
import { bookingUrl } from "@/lib/firmDialerExtras";
import { useFirmSession } from "@/lib/firmTeam";
import { isSalesperson } from "@/lib/firmModules";
import { fillScriptBlanks, cleanLines, firmScriptTabs, frontDeskNote, OWN_SCRIPT_FIELDS, withOwnScript, type OwnScript } from "@/lib/firmScripts";

const db = supabase as any;

export function FirmCallScript({ hasBusinessLeads }: { hasBusinessLeads: boolean }) {
  const scope = getAccountScope();
  const session = useFirmSession();
  const canEdit = !!scope && !scope.readOnly && !(session?.position && isSalesperson(session.position));
  const ft = scope?.firmType || "ria";
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState<Record<string, string[]>>({});
  const [own, setOwn] = useState<OwnScript | null>(null);
  const [tab, setTab] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // Dec 31 2026: the to-do "Put in your call script" opens the Dialer with ?script=edit → the editor opens by itself.
  const [pendingEdit, setPendingEdit] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("script");
    if (q === "edit") { navigate("/firm/training?script=edit#call-script"); return; }
    if (q === "open") setOpen(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Dec 31 2026 (Niko): the rep's own booking link, name and firm fill [Booking link], [Your name], [Firm name].
  const [fill, setFill] = useState<{ booking: string | null; me: string | null; firm: string | null; phone?: string | null }>({ booking: null, me: null, firm: null });
  useEffect(() => {
    if (!open || !scope?.clientId) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const who = scope.asUserId || user?.id;
      if (!who) return;
      const [{ data: cal }, { data: m }] = await Promise.all([
        db.from("firm_bdr_calendars").select("id, booking_slug").eq("client_id", scope.clientId).eq("user_id", who).order("created_at").limit(1).maybeSingle(),
        db.from("firm_team_members").select("full_name, phone").eq("client_id", scope.clientId).eq("user_id", who).neq("status", "removed").maybeSingle(),
      ]);
      setFill({ booking: bookingUrl(window.location.origin, cal), me: (m?.full_name || "").split(" ")[0] || null, firm: (scope.name || "").replace(/\s*[·(].*$/, "") || null, phone: m?.phone || null });
    })();
  }, [open, scope?.clientId, scope?.asUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open || !scope?.clientId) return;
    db.from("firm_templates").select("kind, content").eq("client_id", scope.clientId).in("kind", ["booking_questions", "objections", "scripts", "call_script"])
      .then(({ data }: any) => {
        const t: Record<string, string[]> = {}; let o: OwnScript | null = null;
        for (const r of data || []) {
          if (r.kind === "call_script" && r.content && typeof r.content === "object") o = r.content as OwnScript;
          else if (Array.isArray(r.content) && r.content.length) t[r.kind] = r.content;
        }
        setTpl(t); setOwn(o); setLoaded(true);
      });
  }, [open, scope?.clientId]);
  const tabs = useMemo(() => withOwnScript(firmScriptTabs(ft, {
    booking_questions: tpl.booking_questions || defaultTemplate(ft, "booking_questions"),
    objections: tpl.objections || defaultTemplate(ft, "objections"),
    scripts: tpl.scripts || defaultTemplate(ft, "scripts"),
  }, hasBusinessLeads), own), [ft, tpl, hasBusinessLeads, own]);
  const cur = tabs.find((t) => t.key === tab) || tabs[0];

  const startEdit = () => {
    const d: Record<string, string> = {};
    for (const f of OWN_SCRIPT_FIELDS) {
      const mine = own?.[f.key];
      d[f.key] = (mine?.length ? mine : f.key === "main" ? [] : tabs.find((t) => t.key === f.key)?.lines || []).join("\n");
    }
    setDraft(d); setEditing(true);
  };
  useEffect(() => { if (pendingEdit && open && canEdit && loaded && tabs.length) { setPendingEdit(false); startEdit(); } }, [pendingEdit, open, canEdit, loaded, tabs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!scope?.clientId) return;
    const content: OwnScript = {};
    for (const f of OWN_SCRIPT_FIELDS) content[f.key] = cleanLines(draft[f.key] || "");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("firm_templates").upsert({ kind: "call_script", content, updated_by: u.user?.id || null, updated_at: new Date().toISOString() }, { onConflict: "client_id,kind" });
    setBusy(false);
    if (error) return toast.error(error.message);
    setOwn(content); setEditing(false); setTab(content.main?.length ? "main" : "");
    toast.success("Script saved. Everyone on your team sees it on the Dialer's Script button.");
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="text-white/80"><ScrollText className="h-4 w-4 mr-1" /> Script</Button>
      <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(false); }}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <div className="flex items-center gap-2 pr-6">
              <SheetTitle>{editing ? "Edit your script" : "Call script"}</SheetTitle>
              {canEdit && !editing && <Button size="sm" variant="outline" className="ml-auto h-7 text-xs" onClick={() => navigate("/firm/training?script=edit#call-script")}><Pencil className="h-3.5 w-3.5 mr-1" /> Edit in Training</Button>}
            </div>
          </SheetHeader>
          {editing ? (
            <div className="mt-4 space-y-4">
              <p className="text-[12px] text-white/60">One step per line. Leave a box empty to keep the starter lines for that tab.</p>
              {OWN_SCRIPT_FIELDS.map((f) => (
                <label key={f.key} className="block">
                  <span className="text-sm font-semibold text-white">{f.label}</span>
                  <span className="block text-[11px] text-white/50">{f.hint}</span>
                  <textarea rows={f.key === "main" ? 10 : 5} value={draft[f.key] || ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/40" placeholder={f.key === "main" ? "Paste or type your script here" : ""} />
                </label>
              ))}
              <div className="sticky bottom-0 flex gap-2 bg-[hsl(220,35%,10%)] py-3">
                <Button size="sm" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save script"}</Button>
                <Button size="sm" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-3 flex flex-wrap gap-1 rounded-lg bg-white/[0.06] p-1">
                {tabs.map((t) => (
                  <button key={t.key} onClick={() => setTab(t.key)} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${cur.key === t.key ? "bg-[hsl(211,96%,56%)] text-white" : "text-white/60 hover:text-white"}`}>{t.label}</button>
                ))}
              </div>
              <ol className="mt-4 space-y-3">
                {cur.lines.map((l, i) => <li key={i} className="whitespace-pre-wrap rounded-lg border border-white/10 bg-white/[0.03] p-3 text-sm leading-relaxed text-white/85">{fillScriptBlanks(l, fill)}</li>)}
              </ol>
              {!hasBusinessLeads && cur.key === "front" && <p className="mt-4 text-[11px] text-white/40">{frontDeskNote}</p>}
              <p className="mt-2 text-[11px] text-white/40">{canEdit ? "Edit it in Team → Training → Call script. Your team sees it here." : "Your manager writes this script."}</p>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
