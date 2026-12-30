import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  CheckCircle2,
  CreditCard,
  FileSignature,
  Loader2,
  ShieldCheck,
  Sparkles,
  FileText,
  Eye,
  CalendarClock,
  Repeat,
  Check,
  ChevronsUpDown,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { computeAvailableSlots, weeklyMapToRows } from "@/lib/availabilitySlots";
import { BookingSlotPicker } from "@/components/BookingSlotPicker";
import NeuralBackground from "@/components/fx/NeuralBackground";
import PackagePayCard, { packagePayDone, type PackagePlanCtx } from "@/components/packages/PackagePayCard";
import { money } from "@/lib/packages";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";

type Ctx = {
  envelope: any;
  deal: any;
  invoice: any;
  client: any;
  items: any[];
  proposal?: any;
  rep?: any;
  rep_availability?: any;
  rep_timezone?: string | null;
  onboarding_meeting?: any;
  sms?: { consent: boolean; phone_last4: string | null } | null;
  package_plan?: PackagePlanCtx | null;
};

type StepKey = "review" | "pay" | "sign" | "schedule" | "done";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];


function StepIndicator({ current, paid, signed, scheduled }: { current: StepKey; paid: boolean; signed: boolean; scheduled: boolean }) {
  const steps: { key: StepKey; label: string; done: boolean }[] = [
    { key: "review", label: "Review", done: current !== "review" },
    { key: "pay", label: "Pay", done: paid },
    { key: "sign", label: "Sign", done: signed },
    { key: "schedule", label: "Schedule", done: scheduled },
    { key: "done", label: "Done", done: paid && signed && scheduled },
  ];
  return (
    <div className="flex items-center justify-between gap-2 mb-6 px-1">
      {steps.map((s, i) => {
        const active = current === s.key;
        return (
          <div key={s.key} className="flex items-center flex-1">
            <div className="flex flex-col items-center flex-1">
              <div
                className={cn(
                  "h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold border transition-colors",
                  s.done
                    ? "bg-emerald-500 border-emerald-500 text-white"
                    : active
                    ? "bg-primary border-primary text-primary-foreground"
                    : "bg-muted border-border text-muted-foreground",
                )}
              >
                {s.done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
              </div>
              <span className={cn("text-[10px] mt-1 uppercase tracking-wider", active ? "text-foreground" : "text-muted-foreground")}>
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={cn("h-px flex-1 -mt-4 mx-1", s.done ? "bg-emerald-500/50" : "bg-border")} />
            )}
          </div>
        );
      })}
    </div>
  );
}


/** Dec 29 2026: browsers (iPhone Safari above all) block opening a data: link in a new tab, so it opens as a file instead. */
function openDocument(url: string) {
  try {
    if (url.startsWith("data:")) {
      const [head, body] = url.split(",", 2);
      const mime = (head.match(/^data:([^;,]+)/) || [])[1] || "text/html";
      const isB64 = /;base64/i.test(head);
      const bytes = isB64 ? Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(body));
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
      const w = window.open(blobUrl, "_blank");
      if (!w) window.location.href = blobUrl;
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      return;
    }
    window.open(url, "_blank", "noopener");
  } catch { window.open(url, "_blank", "noopener"); }
}

export default function PaySign() {
  const { token } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [signBusy, setSignBusy] = useState(false);
  const [sigMode, setSigMode] = useState<"type" | "draw">("type");
  const [typedSig, setTypedSig] = useState("");
  const [signerName, setSignerName] = useState("");
  const [signerEmail, setSignerEmail] = useState("");
  const [drawn, setDrawn] = useState(false);
  const [signed, setSigned] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [onbPocs, setOnbPocs] = useState<{ user_id: string; full_name: string; email: string | null }[]>([]);
  const [onbPocId, setOnbPocId] = useState("");
  const [onbPocOpen, setOnbPocOpen] = useState(false);
  const [onbAvailability, setOnbAvailability] = useState<any>(null);
  const [onbBusy, setOnbBusy] = useState<{ start: string; end: string }[]>([]);
  const [onbMinNotice, setOnbMinNotice] = useState(0);
  const [onbTimezone, setOnbTimezone] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [smsBusy, setSmsBusy] = useState(false);

  // Ongoing service meetings (optional)
  const [pocs, setPocs] = useState<{ user_id: string; full_name: string; email: string | null }[]>([]);
  const [pocId, setPocId] = useState("");
  const [pocAvailability, setPocAvailability] = useState<any[]>([]);
  const [recurFrequency, setRecurFrequency] = useState<"weekly" | "biweekly">("weekly");
  const [recurDay, setRecurDay] = useState("");
  const [recurTime, setRecurTime] = useState("");
  const [recurNotes, setRecurNotes] = useState("");
  const [recurBusy, setRecurBusy] = useState(false);
  const [recurDone, setRecurDone] = useState<{ first_occurrence: string; count: number } | null>(null);
  const [recurSkipped, setRecurSkipped] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  const [payToggleBusy, setPayToggleBusy] = useState(false);
  const setPayment = async (on: boolean) => {
    setPayToggleBusy(true);
    const { data, error } = await supabase.functions.invoke("pay-sign-context", { body: { share_token: token, action: "set_payment", payment: on } });
    const err = (error as any)?.message || (data as any)?.error;
    if (err) toast.error(err); else await load();
    setPayToggleBusy(false);
  };
  const load = async () => {
    if (!token) return;
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("pay-sign-context", {
      body: { share_token: token, action: "context" },
    });
    if (error || data?.error) {
      setErr(error?.message || data?.error || "Unable to load");
    } else if (["expired", "declined"].includes(String(data?.envelope?.status || ""))) {
      // Replaced by a newer agreement (Onboarding Prep (2) re-submitted) or declined: never show old terms as payable.
      setErr("This Pay & Sign link has been replaced with an updated agreement. Use the newest link from your rep.");
    } else {
      setCtx(data);
      setSignerName(data?.envelope?.recipient_name || "");
      setSignerEmail(data?.envelope?.recipient_email || "");
      if (data?.envelope?.status === "signed") setSigned(true);
    }
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [token]);

  useEffect(() => {
    if (!token) return;
    supabase.functions
      .invoke("pay-sign-context", { body: { share_token: token, action: "list_service_pocs" } })
      .then(({ data }) => { if (data?.pocs) setPocs(data.pocs); });
    supabase.functions
      .invoke("pay-sign-context", { body: { share_token: token, action: "list_onboarding_pocs" } })
      .then(({ data }) => { if (data?.pocs) setOnbPocs(data.pocs); });
  }, [token]);

  // Onboarding is hosted by staff with an assigned Service calendar (not the sales rep). Default to the first one.
  useEffect(() => {
    if (!onbPocId && onbPocs.length > 0) setOnbPocId(onbPocs[0].user_id);
  }, [onbPocs]); // eslint-disable-line

  // Load the selected POC's own availability.
  useEffect(() => {
    if (!token || !onbPocId) { setOnbAvailability(null); return; }
    setSelectedSlot("");
    supabase.functions
      .invoke("pay-sign-context", {
        body: { share_token: token, action: "onboarding_poc_availability", poc_user_id: onbPocId },
      })
      .then(({ data }) => {
        setOnbAvailability(data?.availability || null);
        setOnbBusy(Array.isArray(data?.busy) ? data.busy : []);
        setOnbTimezone(data?.timezone || null);
        setOnbMinNotice(typeof data?.min_notice_minutes === "number" ? data.min_notice_minutes : 0);
      });
  }, [token, onbPocId]);

  useEffect(() => {
    if (!token || !pocId) { setPocAvailability([]); return; }
    setRecurDay(""); setRecurTime("");
    supabase.functions
      .invoke("pay-sign-context", {
        body: { share_token: token, action: "service_poc_availability", service_poc_user_id: pocId },
      })
      .then(({ data }) => setPocAvailability(data?.availability || []));
  }, [token, pocId]);

  useEffect(() => {
    const paymentStatus = searchParams.get("payment");
    const sessionId = searchParams.get("session_id");
    if (searchParams.get("method") === "saved" && sessionId && token) {
      supabase.functions.invoke("pay-sign-context", { body: { share_token: token, action: "confirm_method", session_id: sessionId } })
        .then(() => { toast.success("Payment method saved."); load(); });
    }
    if (paymentStatus === "success" && sessionId && token) {
      supabase.functions.invoke("pay-sign-context", {
        body: { share_token: token, action: "mark_paid", session_id: sessionId },
      }).then(({ data, error }) => {
        if (error || data?.error) {
          console.warn("mark_paid failed", error || data?.error);
        } else {
          toast.success("Payment received. Thank you!");
          load();
        }
      });
    }
    if (paymentStatus === "cancelled") {
      toast.info("Payment was cancelled.");
    }
    // eslint-disable-next-line
  }, [token]);

  const priceLine = useMemo(() => {
    const d = ctx?.deal;
    if (!d) return "";
    if (d.package) {
      const PK: Record<string, string> = { growth: "Growth", command_center: "Command Center", enterprise: "Enterprise" };
      if (d.billing_cadence === "annual") return `${PK[d.package]} — annual ${money(d.annual_amount_first)} first year${d.payment_plan ? ` (2 payments of ${money(Number(d.annual_amount_first || 0) / 2)}, 30 days apart)` : ""}, then ${money(d.annual_amount_renewal)}/year`;
      if ((d.terms || {}).payment === false) return `${PK[d.package]} — no charge today (sign only)`;
      const setup = `Setup ${money(d.initial_fee)}`;
      const ongoing = d.pricing_model === "commission" ? `${d.commission_rate}% commission year 1, ${d.commission_rate_ongoing}% after` : `${money(d.recurring_fee)}/month`;
      return `${PK[d.package]} — ${setup} + ${ongoing}${d.package === "growth" ? " (after the 90-day guarantee)" : ""}`;
    }
    if (d.pricing_model === "retainer") {
      return `Initial $${Number(d.initial_fee ?? 0).toLocaleString()} + $${Number(d.recurring_fee ?? 0).toLocaleString()}/month retainer`;
    }
    return `Initial $${Number(d.initial_fee ?? 0).toLocaleString()} + ${Number(d.commission_rate ?? 0)}% commission on generated revenue`;
  }, [ctx]);

  const isPkg = !!ctx?.deal?.package && !!ctx?.package_plan;
  const invoicePaid = ctx?.invoice?.invoice_status === "paid";
  // Dec 18 2026: the Onboarding Prep (2) switches — Payment off = no pay step; Service agreement off = nothing to sign.
  const terms = (ctx?.deal?.terms || {}) as { payment?: boolean; agreement?: boolean; client_payment_choice?: boolean };
  const needPay = terms.payment !== false, needSign = terms.agreement !== false;
  // Nothing to sign → nothing to review first.
  useEffect(() => { if (ctx && !needSign) setReviewed(true); }, [ctx, needSign]);
  // Package deals: the pay step is done once paid/clearing, or (wire first) once a method is saved — they can sign while the wire travels.
  const isPaid = !needPay || invoicePaid || (isPkg && packagePayDone(ctx?.package_plan));
  const initialFeeDue = Number(ctx?.deal?.initial_fee ?? 0);
  const amountDue = initialFeeDue;
  const scheduledAt: string | null = ctx?.onboarding_meeting?.starts_at || null;
  const scheduled = !!scheduledAt;
  const bothDone = isPaid && (signed || !needSign);
  const allDone = bothDone && scheduled;

  const slots = useMemo(() => {
    // Onboarding times come only from the selected host's Service calendar.
    const availability = onbPocId ? onbAvailability : null;
    const tz = onbTimezone || "America/Los_Angeles";
    if (!availability) return [];
    return computeAvailableSlots(weeklyMapToRows(availability), {
      durationMinutes: 60,
      slotIntervalMinutes: 30,
      minNoticeMinutes: onbMinNotice,
      daysAhead: 14,
      timeZone: tz,
      booked: onbBusy.map((b) => ({ start: new Date(b.start), end: new Date(b.end) })), // Dec 18 2026: no double-booking the host
    }).map((d) => ({
      date: d,
      label: d.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
    }));
  }, [onbPocId, onbAvailability, onbTimezone, onbMinNotice, onbBusy]);

  const currentStep: StepKey = allDone
    ? "done"
    : !reviewed
    ? "review"
    : !isPaid
    ? "pay"
    : !signed && needSign
    ? "sign"
    : "schedule";

  // Dec 29 2026 (Niko): drawing works with a finger on phones (pointer events, no page scroll while drawing), lands where the
  // finger is (the canvas is scaled by CSS), and uses a real color (canvas can't read CSS variables, so the ink was invisible).
  const canvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!; const rect = c.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (c.width / rect.width), y: (e.clientY - rect.top) * (c.height / rect.height) };
  };
  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    drawing.current = true;
    const c = canvasRef.current!; const ctx2 = c.getContext("2d")!;
    try { c.setPointerCapture(e.pointerId); } catch { /* older browsers */ }
    ctx2.strokeStyle = "#3b82f6"; ctx2.lineWidth = 3; ctx2.lineCap = "round"; ctx2.lineJoin = "round"; ctx2.beginPath();
    const pt = canvasPoint(e); ctx2.moveTo(pt.x, pt.y);
  };
  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    e.preventDefault();
    const c = canvasRef.current!; const ctx2 = c.getContext("2d")!;
    const pt = canvasPoint(e); ctx2.lineTo(pt.x, pt.y); ctx2.stroke();
    setDrawn(true);
  };
  const endDraw = () => { drawing.current = false; };
  const clearDraw = () => {
    const c = canvasRef.current; if (!c) return;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setDrawn(false);
  };

  const handleSign = async () => {
    if (!token) return;
    if (!signerName.trim() || !signerEmail.trim()) return toast.error("Name and email required");
    if (sigMode === "type" && !typedSig.trim()) return toast.error("Type your signature");
    if (sigMode === "draw" && !drawn) return toast.error("Draw your signature");
    const signatureData = sigMode === "type" ? typedSig : canvasRef.current?.toDataURL() || null;
    setSignBusy(true);
    const { data, error } = await supabase.functions.invoke("document-envelope-action", {
      body: { share_token: token, action: "sign", signer_name: signerName, signer_email: signerEmail, signature_data: signatureData },
    });
    setSignBusy(false);
    if (error || data?.error) {
      toast.error(error?.message || data?.error || "Signing failed");
      return;
    }
    toast.success("Service agreement signed.");
    setSigned(true);
    load();
  };

  const handleSchedule = async () => {
    if (!token || !selectedSlot) return;
    const isReschedule = rescheduling;
    setScheduleBusy(true);
    const { data, error } = await supabase.functions.invoke("pay-sign-context", {
      body: {
        share_token: token,
        action: isReschedule ? "reschedule_onboarding" : "schedule_onboarding",
        starts_at: selectedSlot,
        poc_user_id: onbPocId || undefined,
      },
    });
    setScheduleBusy(false);
    if (error || data?.error) {
      toast.error(error?.message || data?.error || (isReschedule ? "Couldn't reschedule onboarding" : "Couldn't schedule onboarding"));
      return;
    }
    toast.success(isReschedule ? "Onboarding meeting rescheduled." : "Onboarding meeting scheduled.");
    setRescheduling(false);
    setSelectedSlot("");
    load();
  };


  const handleRecurring = async () => {
    if (!token || !pocId || recurDay === "" || !recurTime) return;
    setRecurBusy(true);
    const { data, error } = await supabase.functions.invoke("pay-sign-context", {
      body: {
        share_token: token,
        action: "schedule_recurring_service_meeting",
        service_poc_user_id: pocId,
        frequency: recurFrequency,
        day_of_week: Number(recurDay),
        time: recurTime,
        notes: recurNotes.trim() || null,
      },
    });
    setRecurBusy(false);
    if (error || data?.error) {
      toast.error(error?.message || data?.error || "Couldn't set up recurring meetings");
      return;
    }
    toast.success("Recurring service meetings scheduled.");
    setRecurDone({ first_occurrence: data.first_occurrence, count: data.count });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (err || !ctx) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <Card className="p-8 max-w-md text-center">
          <h1 className="text-lg font-semibold mb-2">Link unavailable</h1>
          <p className="text-sm text-muted-foreground">{err || "This Pay & Sign link is invalid or has expired."}</p>
        </Card>
      </div>
    );
  }

  const agreementDoc = ctx.items?.find((i: any) => /agreement/i.test(i.document_name)) || ctx.items?.[0];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <NeuralBackground force="calm" />
      <div className="relative z-[1] max-w-3xl mx-auto p-4 md:p-10">
        {/* Header */}
        <div className="mb-6 flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">NewLight · Pay & Sign</p>
            <h1 className="text-2xl font-semibold">
              Welcome{ctx.client?.name ? `, ${ctx.client.name}` : ""}
            </h1>
          </div>
        </div>

        <StepIndicator current={currentStep} paid={isPaid} signed={signed} scheduled={scheduled} />

        {ctx.sms && (
          <Card className="p-4 mb-6">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-primary"
                checked={!!ctx.sms.consent}
                disabled={smsBusy}
                onChange={async (e) => {
                  const consent = e.target.checked;
                  setSmsBusy(true);
                  const { data, error } = await supabase.functions.invoke("pay-sign-context", {
                    body: { share_token: token, action: "set_sms_consent", consent },
                  });
                  setSmsBusy(false);
                  if (error || data?.error) { toast.error("Couldn't save your text preference. Please try again."); return; }
                  setCtx((c) => (c ? { ...c, sms: { ...(c.sms as any), consent } } : c));
                  toast.success(consent ? "You'll get text reminders before your meetings." : "Text reminders turned off.");
                }}
              />
              <span className="text-sm">
                <span className="font-medium">Text me reminders about my meetings</span>
                {ctx.sms.phone_last4 ? <span className="text-muted-foreground"> (phone ending {ctx.sms.phone_last4})</span> : null}
                <span className="block text-xs text-muted-foreground mt-1">
                  Optional. Meeting confirmations and reminders only. Msg &amp; data rates may apply. Reply STOP to opt out anytime.
                </span>
              </span>
            </label>
          </Card>
        )}

        {/* Terms summary */}
        <Card className="p-6 mb-6">
          <p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Your agreement</p>
          <p className="text-lg font-medium mb-1">{ctx.envelope.title}</p>
          <p className="text-sm text-muted-foreground">{priceLine || "Terms will be confirmed during your closing meeting."}</p>
        </Card>

        {/* Done state */}
        {allDone && (
          <Card className="p-8 mb-6 bg-emerald-500/10 border-emerald-500/40">
            <div className="flex items-start gap-4">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 shrink-0" />
              <div>
                <h2 className="text-lg font-semibold text-emerald-500 mb-1">You're all set.</h2>
                <p className="text-sm text-muted-foreground">
                  {invoicePaid ? "Payment received" : "Your payment is on its way (we'll confirm when it arrives)"}, service agreement signed, and your onboarding meeting is booked for{" "}
                  <span className="text-foreground font-medium">
                    {new Date(scheduledAt!).toLocaleString([], { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </span>
                  . A welcome email with your signed copy and meeting details is on its way.
                </p>
                {!rescheduling && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={() => { setSelectedSlot(""); setRescheduling(true); }}
                  >
                    <CalendarClock className="h-4 w-4 mr-2" />
                    Reschedule
                  </Button>
                )}
              </div>

            </div>
          </Card>
        )}


        {/* Review agreement */}
        {!bothDone && needSign && (
          <Card className="p-6 mb-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center", reviewed ? "bg-emerald-500/15 text-emerald-500" : "bg-primary/15 text-primary")}>
                  {reviewed ? <CheckCircle2 className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="text-base font-semibold">Step 1 · Review service agreement</h2>
                  <p className="text-xs text-muted-foreground">
                    Read the full agreement below. Payment and signature unlock after you confirm you've reviewed it.
                  </p>
                </div>
              </div>
              {reviewed && <span className="text-xs px-2 py-1 rounded bg-emerald-500/15 text-emerald-500">Reviewed</span>}
            </div>

            {ctx.proposal && (
              <div className="mb-4 rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-2">
                  What your rep locked in
                </p>
                {ctx.proposal.offer_summary && (
                  <p className="text-sm text-foreground whitespace-pre-wrap mb-3">{ctx.proposal.offer_summary}</p>
                )}
                <div className="flex flex-wrap gap-6 text-sm">
                  <div>
                    <span className="text-muted-foreground text-xs block">Setup fee</span>
                    <span className="font-medium">${Number(ctx.proposal.setup_fee ?? 0).toLocaleString()}</span>
                  </div>
                  {!needPay && (
                    <div>
                      <span className="text-muted-foreground text-xs block">Due today</span>
                      <span className="font-medium text-emerald-500">$0 · sign only</span>
                    </div>
                  )}
                  <div>
                    <span className="text-muted-foreground text-xs block">Monthly</span>
                    <span className="font-medium">${Number(ctx.proposal.monthly_fee ?? 0).toLocaleString()}</span>
                  </div>
                </div>
              </div>
            )}

            {agreementDoc?.document_url ? (
              <div className="rounded-lg border border-border overflow-hidden bg-white">
                <iframe
                  src={agreementDoc.document_url}
                  title="Service Agreement"
                  className="w-full h-[520px] bg-white"
                />
              </div>
            ) : (
              <div className="p-6 text-sm text-muted-foreground border border-dashed border-border rounded-lg">
                Agreement document not attached. Please contact your NewLight rep.
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 mt-4">
              {!reviewed && (
                <Button onClick={() => setReviewed(true)} variant="default">
                  <Eye className="h-4 w-4 mr-2" /> I've reviewed the agreement
                </Button>
              )}
              {agreementDoc?.document_url && (
                <Button variant="outline" onClick={() => openDocument(agreementDoc.document_url)}>Open in new tab</Button>
              )}
            </div>
          </Card>
        )}

        {/* Dec 29 2026 (Niko): the client's own "Pay now" switch, on every agreement, on by default. */}
        {!bothDone && !signed && !(isPkg && packagePayDone(ctx?.package_plan)) && !invoicePaid && (
          <Card className="p-4 mb-6">
            <button type="button" disabled={payToggleBusy} onClick={() => setPayment(!needPay)} className="flex w-full items-center justify-between gap-3 text-left disabled:opacity-50">
              <span><span className="block text-sm font-semibold">Pay now</span>
                <span className="block text-xs text-muted-foreground">{needPay ? "On: pay the setup by card today; the card is saved for the monthly payments." : "Off: nothing is charged today (setup $0). You only sign; NewLight will invoice you separately."}</span></span>
              {payToggleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition", needPay ? "bg-primary" : "bg-muted")}><span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition", needPay ? "left-[18px]" : "left-0.5")} /></span>}
            </button>
          </Card>
        )}

        {/* Payment card */}
        {!bothDone && needPay && isPkg && token && (
          <PackagePayCard token={token} deal={ctx.deal} plan={ctx.package_plan!} enabled={reviewed} onChanged={load} />
        )}
        {!bothDone && needPay && !isPkg && (
          <Card className={cn("p-6 mb-6 transition-opacity", !reviewed && "opacity-50 pointer-events-none")}>
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center", isPaid ? "bg-emerald-500/15 text-emerald-500" : "bg-primary/15 text-primary")}>
                  {isPaid ? <CheckCircle2 className="h-5 w-5" /> : <CreditCard className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="text-base font-semibold">Step 2 · Initial payment</h2>
                  <p className="text-xs text-muted-foreground">
                    {isPaid ? "Payment received." : `Amount due: $${amountDue.toLocaleString()}`}
                  </p>
                </div>
              </div>
              {isPaid && <span className="text-xs px-2 py-1 rounded bg-emerald-500/15 text-emerald-500">Paid</span>}
            </div>
            {!isPaid && (
              <p className="text-sm text-muted-foreground">
                Payment details for this agreement come from your NewLight rep. Please contact them if you don't see a payment option.
              </p>
            )}
          </Card>
        )}

        {/* Signature card */}
        {!bothDone && needSign && (
          <Card className={cn("p-6 mb-6 transition-opacity", (!reviewed || !isPaid) && !signed && "opacity-50 pointer-events-none")}>
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center", signed ? "bg-emerald-500/15 text-emerald-500" : "bg-primary/15 text-primary")}>
                  {signed ? <CheckCircle2 className="h-5 w-5" /> : <FileSignature className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="text-base font-semibold">Step 3 · Sign your service agreement</h2>
                  <p className="text-xs text-muted-foreground">
                    {signed ? "Signature recorded with a verified audit trail." : "Type or draw your signature below."}
                  </p>
                </div>
              </div>
              {signed && <span className="text-xs px-2 py-1 rounded bg-emerald-500/15 text-emerald-500">Signed</span>}
            </div>

            {!signed && (
              <>
                <div className="grid sm:grid-cols-2 gap-3 mb-4">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Full name</label>
                    <Input value={signerName} onChange={(e) => setSignerName(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Email</label>
                    <Input type="email" value={signerEmail} onChange={(e) => setSignerEmail(e.target.value)} />
                  </div>
                </div>
                <Tabs value={sigMode} onValueChange={(v) => setSigMode(v as any)}>
                  <TabsList className="grid grid-cols-2 w-full max-w-xs">
                    <TabsTrigger value="type">Type</TabsTrigger>
                    <TabsTrigger value="draw">Draw</TabsTrigger>
                  </TabsList>
                  <TabsContent value="type" className="pt-3">
                    <Input value={typedSig} onChange={(e) => setTypedSig(e.target.value)}
                      placeholder="Type your full name" className="text-2xl h-16" style={{ fontFamily: "cursive" }} />
                  </TabsContent>
                  <TabsContent value="draw" className="pt-3 space-y-2">
                    <canvas ref={canvasRef} width={600} height={140}
                      className="w-full border border-border rounded bg-white/[0.02] cursor-crosshair"
                      style={{ touchAction: "none" }}
                      onPointerDown={startDraw} onPointerMove={moveDraw} onPointerUp={endDraw} onPointerCancel={endDraw} onPointerLeave={endDraw} />
                    <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={clearDraw}>Clear</Button></div>
                  </TabsContent>
                </Tabs>
                <Button onClick={handleSign} disabled={signBusy || !reviewed} className="mt-4 w-full sm:w-auto">
                  {signBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                  Adopt & Sign
                </Button>
              </>
            )}
          </Card>
        )}

        {/* Schedule onboarding */}
        {(!allDone || rescheduling) && (
          <Card className={cn("p-6 mb-6 transition-opacity", !bothDone && "opacity-50 pointer-events-none")}>
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center", scheduled ? "bg-emerald-500/15 text-emerald-500" : "bg-primary/15 text-primary")}>
                  {scheduled ? <CheckCircle2 className="h-5 w-5" /> : <CalendarClock className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="text-base font-semibold">
                    {rescheduling ? "Pick a new onboarding time" : "Step 4 · Schedule onboarding meeting"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {rescheduling
                      ? "Choose a new time below — we'll email everyone the update."
                      : scheduled
                      ? "Your onboarding meeting is booked."
                      : bothDone
                      ? `1 hour with ${onbPocs.find((p) => p.user_id === onbPocId)?.full_name || "your NewLight onboarding team"}.`
                      : "Unlocks once payment and signature are complete."}
                  </p>
                </div>
              </div>
              {scheduled && !rescheduling && <span className="text-xs px-2 py-1 rounded bg-emerald-500/15 text-emerald-500">Scheduled</span>}
              {rescheduling && (
                <Button variant="ghost" size="sm" onClick={() => { setRescheduling(false); setSelectedSlot(""); }}>
                  Cancel
                </Button>
              )}
            </div>

            {(!scheduled || rescheduling) && (
              <div className="space-y-3">
                {onbPocs.length > 0 && (
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Meeting host</label>
                    <Popover open={onbPocOpen} onOpenChange={setOnbPocOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={onbPocOpen}
                          className="w-full justify-between"
                        >
                          {onbPocs.find((p) => p.user_id === onbPocId)?.full_name || "— Select a person —"}
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                        <Command>
                          <CommandInput placeholder="Search employees..." />
                          <CommandList>
                            <CommandEmpty>No employee found.</CommandEmpty>
                            <CommandGroup>
                              {onbPocs.map((p) => (
                                <CommandItem
                                  key={p.user_id}
                                  value={`${p.full_name} ${p.user_id}`}
                                  onSelect={() => {
                                    setOnbPocId(p.user_id);
                                    setOnbPocOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      onbPocId === p.user_id ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  {p.full_name}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>
                )}
                {slots.length === 0 ? (
                  <div className="p-4 text-sm text-muted-foreground border border-dashed border-border rounded-lg">
                    No times are currently published. Your NewLight rep will reach out to schedule.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <BookingSlotPicker
                      slots={slots}
                      selectedSlot={selectedSlot}
                      onSelectSlot={setSelectedSlot}
                    />
                    <Button onClick={handleSchedule} disabled={scheduleBusy || !selectedSlot} className="w-full sm:w-auto">
                      {scheduleBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CalendarClock className="h-4 w-4 mr-2" />}
                      {rescheduling ? "Confirm new time" : "Confirm onboarding time"}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Card>
        )}




        {/* Ongoing service meetings (optional) */}
        {scheduled && !recurSkipped && (
          <Card className="p-6 mb-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center", recurDone ? "bg-emerald-500/15 text-emerald-500" : "bg-primary/15 text-primary")}>
                  {recurDone ? <CheckCircle2 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="text-base font-semibold">Ongoing Service Meetings</h2>
                  <p className="text-xs text-muted-foreground">
                    {recurDone
                      ? `${recurDone.count} meetings scheduled, starting ${new Date(recurDone.first_occurrence).toLocaleString([], { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}.`
                      : "Optional — set a recurring check-in with your service point of contact. You can skip this and arrange it later."}
                  </p>
                </div>
              </div>
              {recurDone && <span className="text-xs px-2 py-1 rounded bg-emerald-500/15 text-emerald-500">Scheduled</span>}
            </div>

            {!recurDone && (
              pocs.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground border border-dashed border-border rounded-lg">
                  No service contacts are published yet. Your NewLight team will arrange these meetings with you.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Service point of contact</label>
                      <select
                        value={pocId}
                        onChange={(e) => setPocId(e.target.value)}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                      >
                        <option value="">— Select a person —</option>
                        {pocs.map((p) => (
                          <option key={p.user_id} value={p.user_id}>{p.full_name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Frequency</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(["weekly", "biweekly"] as const).map((f) => (
                          <Button
                            key={f}
                            type="button"
                            variant={recurFrequency === f ? "default" : "outline"}
                            onClick={() => setRecurFrequency(f)}
                          >
                            {f === "weekly" ? "Weekly" : "Bi-Weekly"}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {pocId && (
                    pocAvailability.length === 0 ? (
                      <div className="p-4 text-sm text-muted-foreground border border-dashed border-border rounded-lg">
                        This contact hasn't published availability yet. Add a note below and your team will confirm times.
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">Day</label>
                          <select
                            value={recurDay}
                            onChange={(e) => { setRecurDay(e.target.value); setRecurTime(""); }}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                          >
                            <option value="">— Select a day —</option>
                            {pocAvailability.map((a: any) => (
                              <option key={`${a.day_of_week}-${a.start_time}`} value={String(a.day_of_week)}>
                                {DAY_NAMES[a.day_of_week]} ({a.start_time?.slice(0, 5)}–{a.end_time?.slice(0, 5)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">Time</label>
                          <select
                            value={recurTime}
                            onChange={(e) => setRecurTime(e.target.value)}
                            disabled={recurDay === ""}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm disabled:opacity-50"
                          >
                            <option value="">— Select a time —</option>
                            {pocAvailability
                              .filter((a: any) => String(a.day_of_week) === recurDay)
                              .flatMap((a: any) => {
                                const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
                                const step = Number(a.slot_interval_minutes) || 30;
                                const out: string[] = [];
                                for (let m = toMin(a.start_time); m + step <= toMin(a.end_time); m += step) {
                                  out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
                                }
                                return out;
                              })
                              .map((t: string) => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                      </div>
                    )
                  )}

                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Notes for the service team</label>
                    <Textarea
                      value={recurNotes}
                      onChange={(e) => setRecurNotes(e.target.value)}
                      placeholder="Best days/times, who should attend, anything the service team should know."
                      rows={3}
                    />
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button onClick={handleRecurring} disabled={recurBusy || !pocId || recurDay === "" || !recurTime}>
                      {recurBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Repeat className="h-4 w-4 mr-2" />}
                      Set Up Recurring Meetings
                    </Button>
                    <Button variant="ghost" onClick={() => setRecurSkipped(true)}>Skip for now</Button>
                  </div>
                </div>
              )
            )}
          </Card>
        )}

        <div className="mt-8 flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" />
          Secured with a cryptographic audit trail. IP address, timestamp, and user agent are recorded on signature.
        </div>
      </div>
    </div>
  );
}
