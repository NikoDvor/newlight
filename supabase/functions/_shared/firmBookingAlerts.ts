// Dec 30 2026 (Niko): when someone books on a firm's booking page or regular meeting link, the calendar owner gets a
// text and an email, and the person who booked gets a confirmation (email always; text only once the firm's texting
// registration is approved). Wording is factual scheduling information only — no marketing claims — so it needs no
// compliance approval. Pure builders; sent by firm-meeting-messages through deliverEmail / deliverSms. Tested in
// src/test/firmBookingAlerts.test.ts.
export interface BookingInfo {
  firm: string; owner: string; when: string; kind: "booking page" | "regular meeting";
  name: string; phone?: string | null; email?: string | null; notes?: string | null; link?: string | null;
}

export function ownerAlert(b: BookingInfo): { subject: string; text: string; sms: string } {
  const lines = [
    `New booking on your ${b.kind}: ${b.name}`,
    `When: ${b.when}`,
    b.phone ? `Phone: ${b.phone}` : "",
    b.email ? `Email: ${b.email}` : "",
    b.notes ? `Notes: ${b.notes}` : "",
    b.link ? `Meeting link: ${b.link}` : "No meeting link is set yet. Add yours in your calendar settings.",
  ].filter(Boolean);
  return {
    subject: `New booking: ${b.name} · ${b.when}`,
    text: lines.join("\n"),
    sms: `${b.firm}: new booking, ${b.name}, ${b.when}.${b.phone ? ` ${b.phone}.` : ""}`.slice(0, 300),
  };
}

export function bookerConfirmation(b: BookingInfo): { subject: string; text: string; sms: string } {
  const first = b.name.split(/\s+/)[0] || "there";
  return {
    subject: `You're booked with ${b.owner} · ${b.when}`,
    text: [
      `Hi ${first},`,
      "",
      `You're booked with ${b.owner} at ${b.firm} on ${b.when}.`,
      b.link ? `Join here: ${b.link}` : `${b.owner} will reach you at the number you gave.`,
      "",
      "Need a different time? Just reply to this email.",
    ].join("\n"),
    sms: `${b.firm}: you're booked with ${b.owner}, ${b.when}.${b.link ? ` Join: ${b.link}` : ""} Reply STOP to opt out.`.slice(0, 320),
  };
}
