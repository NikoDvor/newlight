import { useQuery } from "@tanstack/react-query";
import { Mail, MessageSquare } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/**
 * "Meeting messages": every automated text and email about a lead's meetings (what, when, status), read from the
 * send logs through nl_meeting_message_log. Admins see it for any lead; a salesman for their own.
 */
const STEP: Record<string, string> = {
  booked: "Confirmation", h48: "48 hours before", h24: "24 hours before", h5: "5 hours before", h2: "2 hours before · Zoom link",
  m15: "15 minutes before", no_show: "No-show", lost: "Lost", thanks: "Thank you + next meeting", rep_15m: "Salesman heads-up", rebook_link: "Rebook link",
};
const STATUS: Record<string, { label: string; cls: string }> = {
  sent: { label: "Sent", cls: "text-emerald-300 bg-emerald-400/10" },
  suppressed: { label: "Not sent", cls: "text-amber-300 bg-amber-400/10" },
  failed: { label: "Failed", cls: "text-red-300 bg-red-400/10" },
};

interface Row { sent_at: string; channel: string; step: string | null; recipient: string; status: string; detail: string | null; preview: string | null }

export default function MeetingMessagesList({ leadId, eventId }: { leadId?: string | null; eventId?: string | null }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["meeting-messages", leadId ?? null, eventId ?? null],
    enabled: !!(leadId || eventId),
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("nl_meeting_message_log", { _lead: leadId ?? null, _event: eventId ?? null });
      if (error) throw new Error(error.message);
      return (data || []) as Row[];
    },
  });
  if (!leadId && !eventId) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3" data-testid="meeting-messages">
      <div className="text-xs font-semibold text-white mb-2">Meeting messages</div>
      {isLoading ? <p className="text-xs text-white/45">Loading…</p>
        : error ? <p className="text-xs text-red-300">Couldn't load the messages.</p>
        : !data?.length ? <p className="text-xs text-white/45">No automated texts or emails yet for this lead's meetings.</p>
        : (
          <ul className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {data.map((r, i) => {
              const st = STATUS[r.status] || { label: r.status, cls: "text-white/60 bg-white/5" };
              return (
                <li key={`${r.sent_at}-${i}`} className="border-t border-white/5 pt-1.5 text-xs text-white/80">
                  <div className="flex items-center gap-2">
                    {r.channel === "text" ? <MessageSquare className="h-3.5 w-3.5 text-sky-300 shrink-0" /> : <Mail className="h-3.5 w-3.5 text-indigo-300 shrink-0" />}
                    <span className="font-medium">{STEP[r.step || ""] || r.step || "Message"}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${st.cls}`}>{st.label}</span>
                    <span className="ml-auto text-[10px] text-white/45 whitespace-nowrap">
                      {new Date(r.sent_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    </span>
                  </div>
                  <div className="pl-5 text-[11px] text-white/50 break-words">
                    {r.channel === "text" ? "Text" : "Email"} to {r.recipient}{r.preview ? ` · ${r.preview}` : ""}
                    {r.status !== "sent" && r.detail ? <span className="block text-amber-200/80">{r.detail}</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
