// Guide entries for pages NewLight's admin and firm accounts share (same screens, firm words swapped in by
// scopedText at runtime: "salesman" → the firm's word, "clients" → households / policyholders…).
import type { GuideEntry } from "./types";

export const SHARED: GuideEntry[] = [
  {
    paths: ["/admin/statistics", "/firm/statistics"],
    summary: "Every sales number for any day, week, month, quarter or year, compared with the period before and trended over time.",
    steps: [
      { find: "Day", title: "Pick the period", body: "Day, Week, Month, Quarter, Year or All time. Every number on the page follows it, compared with the period before." },
      { find: "Overview", title: "The tabs", body: "Overview, Revenue, Close Rates, Funnel, Cold Outreach, Meetings, Losses and By salesman. Each one is a different way to look at the same pipeline." },
      { find: "Trend · is it improving?", title: "Is it improving?", body: "The trend line shows whether this period is better or worse than the ones before it." },
      { find: "Objections ·", title: "Objections", body: "What prospects pushed back with, this period against the last one, so coaching goes where it matters." },
      { find: "Lost reasons", title: "Why deals were lost", body: "Every lost lead's reason, counted. Fix the top one first." },
      { find: "Lead journey funnel", title: "The funnel", body: "How many leads made it from each step to the next, and where most of them drop off." },
      { find: "Time to Close", title: "Time to close", body: "How many meetings and how many days it takes from the first meeting to a signed client." },
    ],
    qa: [
      { q: "What's our close rate?", a: "Statistics → Close Rates: conversion at every stage, for everyone or one salesman.", k: ["close rate", "conversion", "win rate"] },
      { q: "Why are we losing deals?", a: "Statistics → Losses and the Lost reasons card.", k: ["lost", "losing", "objections"], step: 5 },
      { q: "How is each salesman doing?", a: "Statistics → By salesman, or Salesmen Performance for dials and hours.", k: ["salesman stats", "rep numbers", "leaderboard"] },
    ],
    keywords: ["numbers", "reports", "metrics", "kpi", "close rate", "funnel"],
  },
  {
    paths: ["/admin/lead-organization", "/firm/lead-organization"],
    summary: "Your game plan for the day: who to call, which meetings need an outcome, which deals are about to slip, and every lead by stage.",
    steps: [
      { find: "Today's game plan", title: "Today's game plan", body: "The calls and follow-ups to make today, in order. Work this list top to bottom." },
      { find: "Up next", title: "Up next", body: "What's coming after today's list, so nothing is a surprise." },
      { find: "Don't let these slip", title: "Don't let these slip", body: "Meetings with no outcome logged, no-shows to rebook, replies waiting on you and hot deals with no next step." },
      { find: "Commission on the line", title: "Commission on the line", body: "The money in deals that are close, so you can see what's worth chasing first." },
      { find: "When calls connect", title: "When calls connect", body: "The hours and days your calls get answered most. Plan your dialing around it." },
      { find: "Overview", title: "The views", body: "Overview, Pipeline, All leads, Meetings, Follow-ups and Dead leads: the same leads, sorted for the job you're doing." },
      { find: "Reassign", title: "Reassign, territories and import (managers)", body: "Move leads between salesmen, set who works which towns, and import a list. Only managers see these." },
    ],
    qa: [
      { q: "Who should I call today?", a: "Lead Organization → Today's game plan, then the Dialer.", k: ["call today", "next call", "what to do"], step: 1 },
      { q: "How do I move leads to another salesman?", a: "Lead Organization → Reassign (managers).", k: ["reassign", "transfer leads", "give leads"], step: 7 },
      { q: "Where are leads about to be released?", a: "Lead Organization → Don't let these slip.", k: ["released", "expiring", "slip"], step: 3 },
      { q: "How do I import a list of leads?", a: "Lead Organization → Import, or My Leads → Import.", k: ["import", "upload", "csv"] },
    ],
    keywords: ["leads", "follow ups", "game plan", "territories", "pipeline"],
  },
  {
    paths: ["/employee/lead-organization", "/firm/my/lead-organization"],
    summary: "Your game plan for the day: who to call, which meetings need an outcome, which of your deals are about to slip, and every lead you own by stage.",
    steps: [
      { find: "Today's game plan", title: "Today's game plan", body: "The calls and follow-ups to make today, in order. Work this list top to bottom." },
      { find: "Up next", title: "Up next", body: "What's coming after today's list, so nothing is a surprise." },
      { find: "Don't let these slip", title: "Don't let these slip", body: "Meetings with no outcome logged, no-shows to rebook, replies waiting on you and hot deals with no next step." },
      { find: "Commission on the line", title: "Commission on the line", body: "The money in deals that are close, so you can see what's worth chasing first." },
      { find: "When calls connect", title: "When calls connect", body: "The hours and days your calls get answered most. Plan your dialing around it." },
      { find: "Overview", title: "The views", body: "Overview, Pipeline, All leads, Meetings, Follow-ups and Dead leads: the same leads, sorted for the job you're doing." },
    ],
    qa: [
      { q: "Who should I call today?", a: "Lead Organization → Today's game plan, then the Dialer.", k: ["call today", "next call", "what to do"], step: 1 },
      { q: "Where are leads about to be released?", a: "Lead Organization → Don't let these slip.", k: ["released", "expiring", "slip"], step: 3 },
      { q: "How do I import a list of leads?", a: "Lead Organization → Import, or My Leads → Import.", k: ["import", "upload", "csv"] },
    ],
    keywords: ["leads", "follow ups", "game plan", "territories", "pipeline"],
  },
  {
    paths: ["/admin/meeting-vault", "/firm/meeting-vault"],
    summary: "Every sales meeting ever held or booked, cancelled, moved and no-shows included, with the outcome and recording. Nothing gets lost.",
    steps: [
      { find: "Meetings", title: "Meetings", body: "Search and filter by salesman, date, outcome or company. Open any meeting for the full record." },
      { find: "Lead archive", title: "Lead archive", body: "Leads that went dead or were released, with their whole history, so you can pick them back up." },
      { find: "Export CSV", title: "Export", body: "Download the meetings you've filtered as a spreadsheet." },
    ],
    qa: [
      { q: "Where are old or cancelled meetings?", a: "Meeting Vault: every meeting, cancelled and no-shows too.", k: ["old meetings", "cancelled", "no show", "history"] },
      { q: "Where do dead leads go?", a: "Meeting Vault → Lead archive.", k: ["dead leads", "released leads", "archive"], step: 2 },
    ],
    keywords: ["meetings", "history", "archive", "no-shows"],
  },
  {
    paths: ["/admin/salesmen-performance", "/firm/salesmen-performance"],
    summary: "How hard and how well each salesman is working: dials, days and hours worked, meetings booked and held, and closes.",
    steps: [
      { find: "Day", title: "Pick the period", body: "Day through All time; the team totals and each person follow it." },
      { find: "Dials", title: "Team totals", body: "Dials, days worked, hours dialing, meetings booked and held, and closes for the whole team." },
      { find: "Dials per hour", title: "One salesman's dialing", body: "Dials per hour and how calls ended, for coaching." },
      { find: "Meetings & closes", title: "Meetings and closes", body: "Booked, held, no-shows and close rate for the period." },
      { find: "Day by day & calls by hour", title: "Day by day", body: "Each day and each hour, to see when someone actually dials." },
    ],
    qa: [{ q: "How many dials did my team make?", a: "Salesmen Performance → team totals for any period.", k: ["dials", "calls made", "activity"] }],
    keywords: ["performance", "activity", "dials", "quota", "hours"],
  },
  {
    paths: ["/admin/staff-calendars", "/firm/staff-calendars"],
    summary: "Every real meeting on one calendar, plus each person's own calendar and booking link.",
    steps: [
      { find: "Month", title: "Month, week or day", body: "Switch the view. Click any meeting to open it." },
      { find: "Team calendars", title: "Team calendars", body: "Each person's calendar, working hours and booking link." },
      { find: "All Staff", title: "Filter", body: "Show everyone or one person." },
    ],
    qa: [
      { q: "Where is someone's booking link?", a: "Calendars → Team calendars.", k: ["booking link", "calendar link", "schedule link"], step: 2 },
      { q: "Where can I see all meetings?", a: "Calendars shows every meeting; Meeting Vault keeps the full history.", k: ["all meetings", "calendar"] },
    ],
    keywords: ["calendar", "schedule", "meetings", "booking"],
  },
  {
    paths: ["/admin/recordings", "/firm/recordings"],
    summary: "Recorded meetings, with video, audio and the transcript, for coaching and your records.",
    steps: [{ find: "Upload a recording", title: "Upload one", body: "Meetings on the connected Zoom save here by themselves. Upload anything recorded elsewhere." }],
    qa: [{ q: "Where are meeting recordings?", a: "Recordings: video, audio and transcript for each meeting.", k: ["recording", "video", "transcript", "zoom"] }],
    keywords: ["recordings", "video", "transcript", "coaching"],
  },
  {
    paths: ["/admin/branding"],
    summary: "NewLight's logo, colors and app name, plus every firm's branding requests waiting to be made.",
    steps: [
      { find: "Identity", title: "Name and colors", body: "Company and display name, colors, logos and the app icon. Live Preview shows how it looks." },
      { find: "Live Preview", title: "Live preview", body: "See the changes before you save them." },
    ],
    qa: [
      { q: "Where are firms' branding requests?", a: "System → Branding: the Branding requests list (also on AI Growth Advisor → Today).", k: ["branding request", "look notes", "logo request"] },
      { q: "How do I change NewLight's logo?", a: "System → Branding → Logos.", k: ["logo", "colors", "brand"] },
    ],
    keywords: ["branding", "logo", "colors", "app name"],
  },
  {
    paths: ["/firm/branding"],
    summary: "Your logo, colors and app name, and the one link your team uses to sign in and install the app.",
    steps: [
      { find: "Your team app", title: "Your team app link", body: "One link: your own page with your logo where your team signs in or adds the app to their phone. Text it, email it or put it behind a button on your website." },
      { find: "Request a branding change", title: "Ask for a change", body: "Want a new headline on your sign-in page, other colors or a new logo? Send it here and it gets made for you." },
      { find: "Identity", title: "Name and colors", body: "Company and display name, colors, logos and the app icon. Live Preview shows how it looks." },
    ],
    qa: [
      { q: "How do I change our logo?", a: "Branding → Logos, or Request a branding change.", k: ["logo", "colors", "brand", "icon"], step: 3 },
      { q: "What link do I send my team?", a: "Branding → Your team app: sign in and get the app from one link.", k: ["team link", "sign in link", "login link", "install app", "download app"], step: 1 },
      { q: "How do people install the app?", a: "Send them the link from Branding → Your team app; the page has a one-tap install (or the iPhone steps).", k: ["install", "download", "phone app", "home screen"], step: 1 },
      { q: "How do I ask for a design change?", a: "Branding → Request a branding change.", k: ["request change", "design change", "look", "sign in page"], step: 2 },
    ],
    keywords: ["branding", "logo", "colors", "app name", "install"],
  },
  {
    paths: ["/admin/outreach/*"],
    summary: "One marketing service: what's being done, what's late or waiting, the results, and every piece waiting for compliance approval.",
    steps: [
      { find: "Outreach ·", title: "Which step this is", body: "Step One gets the firm found; Step Two fills the calendar. This service belongs to one of them." },
      { find: "Clients on it", title: "At a glance", body: "Who it's running for, open work, anything late and anything waiting on the client." },
      { find: "studio", title: "The studio", body: "Where the work itself gets done and tracked, stage by stage." },
      { find: "Content Vault", title: "Content Vault", body: "Every draft for this service and where it is: Fix, Pending check, Checked ✓, Firm approved, Approved ✓✓. Nothing goes public without both approvals." },
      { find: "Compliance check", title: "Compliance check", body: "Scan drafts against the marketing rules before they're sent for approval." },
    ],
    qa: [
      { q: "Where do I approve marketing content?", a: "Each service's Content Vault, or Compliance → Approval Queue for firms.", k: ["approve", "content", "post", "ad"], step: 4 },
      { q: "What's late on our marketing?", a: "Open the service; At a glance shows anything late or waiting.", k: ["late", "waiting", "marketing status"], step: 2 },
    ],
    keywords: ["marketing", "outreach", "seo", "website", "ads", "social", "landing pages", "funnels"],
  },
  {
    paths: ["/firm/outreach/*", "/firm/get-found/*"],
    summary: "One marketing service: what's being done, what's late or waiting, the results, and every piece waiting for compliance approval.",
    steps: [
      { find: "Outreach ·", title: "Which step this is", body: "Step One gets the firm found; Step Two fills the calendar. This service belongs to one of them." },
      { find: "studio", title: "The studio", body: "Where the work itself gets done and tracked, stage by stage." },
      { find: "Content Vault", title: "Content Vault", body: "Every draft for this service and where it is: Fix, Pending check, Checked ✓, Firm approved, Approved ✓✓. Nothing goes public without both approvals." },
      { find: "Compliance check", title: "Compliance check", body: "Scan drafts against the marketing rules before they're sent for approval." },
    ],
    qa: [
      { q: "Where do I approve marketing content?", a: "Each service's Content Vault, or Compliance → Approval Queue for firms.", k: ["approve", "content", "post", "ad"], step: 3 },
      { q: "What's late on our marketing?", a: "AI Growth Advisor → Waiting on you and Late.", k: ["late", "waiting", "marketing status"] },
    ],
    keywords: ["marketing", "outreach", "seo", "website", "ads", "social", "landing pages", "funnels"],
  },
];
