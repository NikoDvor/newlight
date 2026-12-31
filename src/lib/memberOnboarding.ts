// Team member onboarding checklist (Dec 28 2026, Niko · Day 3): the steps a new firm team member finishes in their
// first days, worked out from what's already saved (nothing to tick by hand). Pure; tested in src/test/memberOnboarding.test.ts.
// Shown by FirmMyOnboarding on the firm dashboard until every step is done.

export interface MoInput {
  phone?: string | null; meetingRoom?: string | null; sells: boolean;
  calendarLinked: boolean; hoursSet: boolean; practiceOn: boolean; practiced: boolean; calls: number;
}
export interface MoStep { k: string; label: string; done: boolean; how: string; to?: string }

export function onboardingSteps(i: MoInput): MoStep[] {
  const steps: MoStep[] = [
    { k: "phone", label: "Add your mobile number", done: /\d{10}/.test((i.phone || "").replace(/\D/g, "")), how: "Settings → Your profile. Used for new-booking texts and sign-in codes.", to: "/firm/settings#my-profile" },
  ];
  if (i.sells) {
    steps.push(
      { k: "hours", label: "Set the hours people can book you", done: i.hoursSet, how: "My calendar → Settings → your weekly hours.", to: "/firm/my/calendar" },
      { k: "calendar", label: "Connect your own calendar", done: i.calendarLinked, how: "My calendar → Settings → Your own calendar: add the meetings link and paste your calendar's private link.", to: "/firm/my/calendar" },
      { k: "room", label: "Add your meeting room link", done: /^https:\/\//.test(i.meetingRoom || ""), how: "Settings → Your profile → Zoom link. It goes on every meeting, confirmation and reminder.", to: "/firm/settings#my-profile" },
    );
    if (i.practiceOn) steps.push({ k: "practice", label: "Do one practice call", done: i.practiced, how: "Dialer → Practice: a 3-minute call with the practice prospect.", to: "/firm/my/dialer" });
    steps.push({ k: "first_call", label: "Log your first call", done: i.calls > 0, how: "Dialer → Today's 10. Log the outcome after each call.", to: "/firm/my/dialer" });
  }
  return steps;
}

export const onboardingProgress = (s: MoStep[]) => ({ done: s.filter((x) => x.done).length, total: s.length, complete: s.every((x) => x.done) });
