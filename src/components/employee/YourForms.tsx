import { getAccountScope } from "@/lib/accountScope";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BookingLinkCard } from "@/components/calendar/BookingLinkCard";
import { FormLeadPickerCard } from "@/components/employee/FormLeadPicker";
import { ensureBdrCalendar, type BdrCalendar } from "@/lib/bdrCalendar";
import LogExternalMeetingDialog from "@/components/employee/LogExternalMeetingDialog";
import { CalendarPlus, ClipboardCheck, ScrollText, Users, type LucideIcon } from "lucide-react";

type LinkedForm = {
  kind: "link";
  key: string;
  label: string;
  icon: LucideIcon;
  name: string;
  badge: string;
  url: string;
  active: boolean;
  hint: string;
};

type ActionForm = {
  kind: "action";
  key: string;
  label: string;
  icon: LucideIcon;
  name: string;
  badge: string;
  pickerKind: "close-prep" | "pay-sign";
  hint: string;
};

type FormItem = LinkedForm | ActionForm;

export function YourForms() {
  const [cal, setCal] = useState<BdrCalendar | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://newlight-app.com";

  useEffect(() => {
    (async () => {
      const c = await ensureBdrCalendar();
      setCal(c);
    })();
  }, []);

  if (!cal) return null;

  // Firm accounts: one public booking link on the firm's own calendar; no Onboarding Prep or Pay & Sign (NewLight's).
  const firm = !!getAccountScope();
  const firmLink = `${origin}/meet/${cal.booking_slug || (cal as any).id}`;
  const meetingUrl = firm ? firmLink : cal.booking_slug ? `${origin}/sales/meet/${cal.booking_slug}` : "";
  const allForms: FormItem[] = [
    {
      kind: "link",
      key: "form-1",
      label: "Discovery Meeting (1)",
      icon: Users,
      name: "Discovery Form",
      badge: "Books Meeting 1",
      url: cal.booking_slug ? `${origin}/sales/book/${cal.booking_slug}` : "",
      active: cal.booking_active !== false,
      hint: "Your booking link — send it on the call and walk them through booking.",
    },
    {
      kind: "action",
      key: "form-2",
      label: "Onboarding Prep (2)",
      icon: ClipboardCheck,
      name: "Onboarding Prep",
      badge: "Books Meeting 2",
      pickerKind: "close-prep",
      hint: "Fill it at the end of discovery — package, terms, and book Meeting 2 with them. (Cold leads can skip Discovery Meeting (1).)",
    },
    {
      kind: "action",
      key: "form-3",
      label: "Pay & Sign (3)",
      icon: ScrollText,
      name: "Pay & Sign",
      badge: "During Meeting 2",
      pickerKind: "pay-sign",
      hint: "Pick a lead that finished Onboarding Prep (2) — send their Pay & Sign link during the closing meeting and walk them through it.",
    },
  ];
  const forms: FormItem[] = firm
    ? [{ ...(allForms[0] as LinkedForm), label: "Booking link", name: "Book a meeting", badge: "Books the first meeting", url: firmLink, hint: "Send it on the call: they pick a time and it lands on your calendar." }]
    : allForms;

  return (
    <Card data-tour="forms" className="border border-primary/20 bg-card/60 backdrop-blur-xl shadow-[0_0_0_1px_hsla(211,96%,60%,0.05),0_8px_32px_-12px_hsla(211,96%,40%,0.25),inset_0_1px_0_hsla(200,100%,80%,0.06)] p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-foreground">Your Forms</h2>
        <Badge variant="outline" className="text-[10px]">{firm ? "Your booking link" : "3 forms · one per step · plus your meeting link"}</Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {forms.map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.key} className="relative">
              {f.kind === "link" ? (
                <>
                  <BookingLinkCard name={`${f.label} · ${f.name}`} badge={f.badge} url={f.url} />
                  <div className="mt-1.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                    <Icon className="h-3 w-3" />
                    <span className="truncate">{f.hint}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLogOpen(true)}
                    className="mt-1.5 text-[11px] text-primary hover:underline"
                  >
                    Booked elsewhere, or talking now? Log it
                  </button>
                  {!f.active && (
                    <span className="absolute top-3 right-3 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-semibold px-2 py-0.5 border border-amber-500/30">
                      Paused
                    </span>
                  )}
                </>
              ) : (
                <FormLeadPickerCard
                  kind={f.pickerKind}
                  name={`${f.label} · ${f.name}`}
                  badge={f.badge}
                  description={f.hint}
                  icon={Icon}
                />

              )}
            </div>
          );
        })}
      </div>
      {/* Regular meeting link: any extra meeting before the next form. Bookings from a lead you've already met
          attach to that lead automatically as a follow-up, so they count in your meeting stats. */}
      <div className="mt-4 border-t border-border pt-4">
        <BookingLinkCard name="Meeting link · Any extra meeting" badge="Before the next form" url={meetingUrl} />
        <div className="mt-1.5 flex items-start gap-2 text-[10px] text-muted-foreground">
          <CalendarPlus className="h-3 w-3 shrink-0 mt-px" />
          <span>Send this when a lead wants another meeting before Onboarding Prep (2) or Pay &amp; Sign. They enter name, phone, email and notes and pick a time; they get the Zoom link and reminders. It's logged on their lead as a follow-up.</span>
        </div>
      </div>
      <LogExternalMeetingDialog open={logOpen} lead={null} onClose={() => setLogOpen(false)} />
    </Card>
  );
}
