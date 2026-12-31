// Dec 31 2026 (Niko): each person's own mobile number and Zoom link, in account Settings (and My Profile). Saved on their
// team row (firm_team_members.phone / meeting_room_url), which is what the automations read:
//  · phone → new-booking texts to them (firm-meeting-messages), text sign-in codes (firm-two-step), "Get set up" step;
//  · Zoom link → put on every meeting on their calendar (trigger zz_firm_event_room_link / zz_firm_room_link_changed),
//    so confirmations, reminders, calendar invites, the calendar, the lead's profile and Google/Outlook sync carry it.
// Signed-in people save through firm_set_my_phone / firm_set_my_room; NewLight staff managing as them save their row.
import { useEffect, useState } from "react";
import { BadgeCheck, Phone, Video } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";

const db = supabase as any;
const digits = (s: string) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
export const prettyPhone = (s: string) => { const d = digits(s); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : s; };
export const roomLinkOk = (u: string) => /^https:\/\/[^\s]+\.[^\s]+/i.test(u.trim());

export default function FirmMyProfileCard() {
  const scope = getAccountScope();
  const [uid, setUid] = useState<string | null>(null);
  const [row, setRow] = useState<{ phone: string | null; meeting_room_url: string | null; license?: string | null; states?: string | null; position?: string | null } | null>(null);
  const [lic, setLic] = useState("");
  const [sts, setSts] = useState("");
  const [phone, setPhone] = useState("");
  const [room, setRoom] = useState("");
  const [busy, setBusy] = useState<"" | "phone" | "room" | "lic">("");
  const load = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !scope) return;
    // Dec 31 2026: NewLight staff managing as someone edit that person's row, not their own.
    const who = scope.asUserId || user.id;
    setUid(who);
    const { data } = await db.from("firm_team_members").select("phone, meeting_room_url, license, states, position").eq("client_id", scope.clientId).eq("user_id", who).neq("status", "removed").maybeSingle();
    setRow(data || { phone: null, meeting_room_url: null }); setPhone(data?.phone || ""); setRoom(data?.meeting_room_url || ""); setLic(data?.license || ""); setSts(data?.states || "");
  };
  useEffect(() => { load(); }, [scope?.clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!scope) return null;
  const managingAs = !!scope.asUserId; // NewLight staff working in the account as this person

  const savePhone = async () => {
    const d = digits(phone);
    if (d && d.length !== 10) { toast.error("Enter a 10-digit US mobile number"); return; }
    setBusy("phone");
    const { error } = managingAs
      ? await db.from("firm_team_members").update({ phone: d ? prettyPhone(d) : null }).eq("client_id", scope.clientId).eq("user_id", uid)
      : d ? await db.rpc("firm_set_my_phone", { p_phone: d }) : await db.from("firm_team_members").update({ phone: null }).eq("client_id", scope.clientId).eq("user_id", uid);
    setBusy("");
    if (error) { toast.error("Couldn't save", { description: error.message }); return; }
    toast.success(d ? "Mobile number saved" : "Mobile number removed", { description: d ? "New-booking texts and text sign-in codes go to this number." : undefined });
    load();
  };
  const saveRoom = async () => {
    const u = room.trim();
    if (u && !roomLinkOk(u)) { toast.error("Paste the full link", { description: "It starts with https:// (for example https://zoom.us/j/1234567890)." }); return; }
    setBusy("room");
    const { error } = managingAs
      ? await db.from("firm_team_members").update({ meeting_room_url: u || null }).eq("client_id", scope.clientId).eq("user_id", uid)
      : await db.rpc("firm_set_my_room", { p_client_id: scope.clientId, p_url: u || null });
    setBusy("");
    if (error) { toast.error("Couldn't save", { description: error.message }); return; }
    toast.success(u ? "Zoom link saved" : "Zoom link removed", { description: u ? "It's now on your upcoming meetings and every new one." : undefined });
    load();
  };

  // Dec 31 2026 (Niko): each person enters their own license number and licensed states (the Dialer blocks calls
  // outside those states). Signed in: firm_set_my_licenses (only these two fields). Managing as them: their row.
  const licLabel = scope.firmType === "insurance" ? "NPN / license number" : scope.firmType === "recruiter" ? "Licenses or certifications" : "CRD number / registrations";
  const saveLic = async () => {
    const states = sts.toUpperCase().split(/[^A-Z]+/).filter((x) => x.length === 2).join(", ");
    setBusy("lic");
    const { error } = managingAs
      ? await db.from("firm_team_members").update({ license: lic.trim() || null, states: states || null }).eq("client_id", scope.clientId).eq("user_id", uid)
      : await db.rpc("firm_set_my_licenses", { p_client_id: scope.clientId, p_license: lic.trim(), p_states: states });
    setBusy("");
    if (error) { toast.error("Couldn't save", { description: error.message }); return; }
    toast.success("Licenses saved", { description: states ? `The Dialer lets you call people in ${states}.` : undefined });
    load();
  };

  return (
    <div id="my-profile" className="scroll-mt-24 space-y-4 rounded-2xl border border-white/10 p-5" style={{ background: "hsla(218,42%,10%,.7)" }}>
      <div>
        <p className="text-sm font-semibold text-white">Your profile</p>
        <p className="text-xs text-white/50">{managingAs ? "You're managing this person's account: these save to their profile." : "Your own number and meeting link. Only you and your managers see them."}</p>
      </div>
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-sm text-white/85"><Phone className="h-4 w-4 text-white/50" /> Mobile number</p>
        <p className="text-[11px] text-white/45">You get a text when someone books a meeting with you, and text sign-in codes if your account uses them.</p>
        <div className="flex gap-2">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => setPhone(prettyPhone(phone))} inputMode="tel" placeholder="(805) 555-0123" className="h-9 flex-1 border-white/10 bg-white/5 text-xs text-white" />
          <button type="button" onClick={savePhone} disabled={busy !== "" || digits(phone) === digits(row?.phone || "")} className="rounded-md border border-white/15 px-3 text-xs font-semibold text-white/85 hover:bg-white/5 disabled:opacity-40">{busy === "phone" ? "Saving…" : "Save"}</button>
        </div>
        {row && !row.phone && <p className="text-[11px] text-amber-200/80">No number yet, so new bookings reach you by email and the bell only.</p>}
      </div>
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-sm text-white/85"><Video className="h-4 w-4 text-white/50" /> Zoom link</p>
        <p className="text-[11px] text-white/45">In Zoom: Meetings → Personal Room → Copy invitation link. Teams or Google Meet links work too. It goes on every meeting on your calendar, the booking confirmation, the reminders and the calendar invite.</p>
        <div className="flex gap-2">
          <Input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="https://zoom.us/j/1234567890" className="h-9 flex-1 border-white/10 bg-white/5 text-xs text-white" />
          <button type="button" onClick={saveRoom} disabled={busy !== "" || room.trim() === (row?.meeting_room_url || "")} className="rounded-md border border-white/15 px-3 text-xs font-semibold text-white/85 hover:bg-white/5 disabled:opacity-40">{busy === "room" ? "Saving…" : "Save"}</button>
        </div>
        {row && !row.meeting_room_url && <p className="text-[11px] text-amber-200/80">No link yet, so meetings booked with you have no video link.</p>}
      </div>
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-sm text-white/85"><BadgeCheck className="h-4 w-4 text-white/50" /> My licenses</p>
        <p className="text-[11px] text-white/45">Your {licLabel.toLowerCase()} and the states you're licensed or registered in. The Dialer only lets you call people in these states. Your managers see this too.</p>
        <Input value={lic} onChange={(e) => setLic(e.target.value)} placeholder={licLabel} className="h-9 border-white/10 bg-white/5 text-xs text-white" />
        <div className="flex gap-2">
          <Input value={sts} onChange={(e) => setSts(e.target.value)} placeholder="States, e.g. CA, NV, AZ" className="h-9 flex-1 border-white/10 bg-white/5 text-xs text-white" />
          <button type="button" onClick={saveLic} disabled={busy !== "" || (lic.trim() === (row?.license || "") && sts.trim() === (row?.states || ""))} className="rounded-md border border-white/15 px-3 text-xs font-semibold text-white/85 hover:bg-white/5 disabled:opacity-40">Save</button>
        </div>
        {row && !row.states && <p className="text-[11px] text-amber-200/80">No states yet. Add the states you're licensed in so the Dialer checks them.</p>}
      </div>
    </div>
  );
}
