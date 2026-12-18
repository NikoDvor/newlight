import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileUp, Loader2, MonitorPlay, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { ReportKind } from "@/lib/periodReport";

/**
 * The report file for one client and period (Dec 18 2026, Niko): 1) download the draft the app built, 2) edit it
 * anywhere (Word, Google Docs, Claude) and upload the final file, 3) present it in the meeting, 4) send it to the
 * client's owner email from the app (client-report-send attaches the uploaded file). Files: storage bucket
 * "client-reports"; each upload is a client_reports row (report_data.file_path).
 */
const db = supabase as any;
interface Row { id: string; status: string; created_at: string; report_data: any }

export function ReportFiles({ clientId, clientName, kind, periodStart, periodEnd, periodLabel, onDraft }: {
  clientId: string; clientName: string; kind: ReportKind; periodStart: string; periodEnd: string; periodLabel: string; onDraft: () => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    const { data } = await db.from("client_reports").select("id, status, created_at, report_data").eq("client_id", clientId).eq("report_type", kind)
      .eq("period_start", periodStart).order("created_at", { ascending: false }).limit(20);
    setRows((data || []) as Row[]);
  }, [clientId, kind, periodStart]);
  useEffect(() => { load(); }, [load]);

  const files = (rows || []).filter((r) => r.report_data?.file_path);
  const latest = files[0];
  const sent = (rows || []).find((r) => r.status === "sent");

  const upload = async (f: File) => {
    if (!/\.(pdf|docx?|pptx?)$/i.test(f.name)) return toast.error("Upload a PDF, Word or PowerPoint file");
    if (f.size > 25 * 1024 * 1024) return toast.error("Keep the file under 25 MB");
    setBusy("up");
    const safe = f.name.replace(/[^\w.\- ]+/g, "").slice(-80) || "report";
    const path = `${clientId}/${kind}/${periodStart.slice(0, 10)}/${crypto.randomUUID()}-${safe}`;
    const { error: e1 } = await supabase.storage.from("client-reports").upload(path, f, { contentType: f.type || undefined });
    if (e1) { setBusy(null); return toast.error(`Upload failed: ${e1.message}`); }
    const { data: u } = await supabase.auth.getUser();
    const { error: e2 } = await db.from("client_reports").insert({ client_id: clientId, report_type: kind, period_start: periodStart, period_end: periodEnd, status: "ready",
      report_data: { file_path: path, file_name: f.name, size: f.size, uploaded_by: u.user?.id || null, uploaded_at: new Date().toISOString(), label: periodLabel } });
    setBusy(null);
    if (e2) return toast.error(e2.message);
    toast.success("Final report uploaded"); load();
  };
  const present = async (r: Row) => {
    const tab = window.open("about:blank", "_blank");
    const { data, error } = await supabase.storage.from("client-reports").createSignedUrl(r.report_data.file_path, 60 * 60);
    if (error || !data?.signedUrl) { tab?.close(); return toast.error("Couldn't open the file"); }
    if (tab) { tab.opener = null; tab.location.href = data.signedUrl; } else window.location.href = data.signedUrl;
  };
  const send = async (r: Row) => {
    const note = window.prompt(`Email "${r.report_data.file_name}" to ${clientName}'s owner email.\n\nA short note for the email? (optional)`, "");
    if (note === null) return;
    setBusy("send");
    const { data, error } = await supabase.functions.invoke("client-report-send", { body: { report_id: r.id, note } });
    setBusy(null);
    if (error || !(data as any)?.ok) return toast.error((data as any)?.error || "Couldn't send it");
    toast.success(`Sent to ${(data as any).to}`); load();
  };

  return (
    <div className="rounded-2xl border border-sky-400/25 p-4 print:hidden" style={{ background: "hsla(211,60%,14%,.45)" }}>
      <p className="text-sm font-semibold text-white">Report file · {periodLabel}</p>
      <p className="mb-3 text-xs text-white/55">The app builds the draft from live numbers. Download it, edit it in Word, Google Docs or with Claude, upload the final version, then present it in the meeting and send it from here.</p>
      <div className="grid gap-2 sm:grid-cols-4">
        <button type="button" onClick={onDraft} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"><Download className="h-3.5 w-3.5" />1 · Download draft</button>
        <button type="button" disabled={busy === "up"} onClick={() => input.current?.click()} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50">{busy === "up" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}2 · Upload final</button>
        <button type="button" disabled={!latest} onClick={() => latest && present(latest)} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40"><MonitorPlay className="h-3.5 w-3.5" />3 · Present</button>
        <button type="button" disabled={!latest || busy === "send"} onClick={() => latest && send(latest)} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[hsl(211,96%,55%)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{busy === "send" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}4 · Send to client</button>
      </div>
      <input ref={input} type="file" accept=".pdf,.doc,.docx,.ppt,.pptx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
      <div className="mt-3 space-y-1 text-[11px] text-white/55">
        {rows === null ? "Loading…" : !files.length ? "No final version uploaded yet." : files.map((r, i) => (
          <p key={r.id}>{i === 0 ? "Latest: " : ""}<b className="text-white/80">{r.report_data.file_name}</b> · uploaded {new Date(r.report_data.uploaded_at || r.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            {r.status === "sent" ? <span className="text-emerald-300"> · sent {r.report_data.sent_at ? new Date(r.report_data.sent_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ""} to {r.report_data.to}</span> : ""}
            {i > 0 && <button type="button" onClick={() => present(r)} className="ml-2 underline hover:text-white">open</button>}</p>
        ))}
        {sent && !sent.report_data?.file_path && <p className="text-emerald-300">A text version was emailed {new Date(sent.report_data?.sent_at || sent.created_at).toLocaleDateString()}.</p>}
      </div>
    </div>
  );
}
