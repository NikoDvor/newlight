// Call script editor on Team → Training (Dec 31 2026, Niko): editing moved here from the Dialer. Saves the same
// firm_templates kind 'call_script' the Dialer's Script button shows. Each box is one tab of the script.
import { useEffect, useState } from "react";
import { ChevronDown, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { cleanLines, OWN_SCRIPT_FIELDS, type OwnScript } from "@/lib/firmScripts";

const db = supabase as any;
const card = { background: "hsla(218,42%,10%,.7)" };

export function CallScriptEditor({ canEdit, startOpen = false }: { canEdit: boolean; startOpen?: boolean }) {
  const scope = getAccountScope();
  const [open, setOpen] = useState(startOpen);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!scope?.clientId) return;
    db.from("firm_templates").select("content").eq("client_id", scope.clientId).eq("kind", "call_script").maybeSingle()
      .then(({ data }: any) => {
        const own = (data?.content || {}) as OwnScript;
        const d: Record<string, string> = {};
        for (const f of OWN_SCRIPT_FIELDS) d[f.key] = (own[f.key] || []).join("\n");
        setDraft(d); setSaved(d); setLoaded(true);
      });
  }, [scope?.clientId]);
  useEffect(() => { if (startOpen) { setOpen(true); setTimeout(() => document.getElementById("call-script")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300); } }, [startOpen]);

  const dirty = OWN_SCRIPT_FIELDS.some((f) => (draft[f.key] || "") !== (saved[f.key] || ""));
  const filled = OWN_SCRIPT_FIELDS.filter((f) => (saved[f.key] || "").trim()).length;
  const save = async () => {
    if (!scope?.clientId) return;
    const content: OwnScript = {};
    for (const f of OWN_SCRIPT_FIELDS) content[f.key] = cleanLines(draft[f.key] || "");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await db.from("firm_templates").upsert({ client_id: scope.clientId, kind: "call_script", content, updated_by: u.user?.id || null, updated_at: new Date().toISOString() }, { onConflict: "client_id,kind" });
    setBusy(false);
    if (error) return toast.error(error.message);
    setSaved({ ...draft });
    toast.success("Script saved. Your team sees it on the Dialer's Script button.");
  };

  return (
    <div id="call-script" className="scroll-mt-24 rounded-2xl border border-white/10 p-4 sm:p-5" style={card}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 text-left">
        <ScrollText className="h-4 w-4 text-white/60" />
        <span className="text-sm font-semibold text-white">Call script</span>
        <span className="text-[11px] text-white/45">{loaded ? `${filled} of ${OWN_SCRIPT_FIELDS.length} parts written` : "…"}</span>
        <ChevronDown className={`ml-auto h-4 w-4 text-white/50 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-3 space-y-4">
          <p className="text-[12px] text-white/55">What your team reads on a call. It shows on the Dialer's <b className="text-white/80">Script</b> button. One step per line; a box left empty keeps the starter lines for that part. [Your name], [Firm name] and [Booking link] fill in for each person.</p>
          {OWN_SCRIPT_FIELDS.map((f) => (
            <label key={f.key} className="block">
              <span className="text-sm font-semibold text-white">{f.label}</span>
              <span className="block text-[11px] text-white/50">{f.hint}</span>
              <textarea rows={f.key === "main" ? 10 : 5} disabled={!canEdit} value={draft[f.key] || ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/40 disabled:opacity-70" placeholder={f.key === "main" ? "Paste or type your script here" : ""} />
            </label>
          ))}
          {canEdit && (
            <div className="flex gap-2">
              <button type="button" disabled={busy || !dirty} onClick={save} className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[hsl(220,40%,12%)] disabled:opacity-40">{busy ? "Saving…" : "Save script"}</button>
              {dirty && <button type="button" onClick={() => setDraft({ ...saved })} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/75">Undo changes</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
