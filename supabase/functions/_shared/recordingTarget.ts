// Pure (Dec 23 2026): shared by zoomRecordings.ts and the browser tests.
/** Where a recording belongs: NewLight's admin account, or the sub-account whose calendar held the meeting. Pure. */
export function recordingTarget(firmClientId: string | null) {
  return firmClientId
    ? { clientId: firmClientId, folder: firmClientId, events: "firm_bdr_calendar_events", leads: "firm_nl_bdr_leads" }
    : { clientId: null, folder: "admin", events: "bdr_calendar_events", leads: "nl_bdr_leads" };
}

