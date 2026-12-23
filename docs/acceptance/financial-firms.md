# Acceptance scripts: financial firm sub-accounts

Run on the demo firm of each type (RIA, Advisor, Hybrid, Insurance) and each package (Growth, Command Center,
Enterprise), then on the pilot firm. A test passes only when every step passes. Record each run in the table at the
end. Plan: `claude/financial-subaccounts-finish-plan.md` (project) and the Docs plan linked there.

Rules for every run:
- Use demo firms or test logins only. Never message a real person. Demo firms never send.
- Note the app version (the `data-commit-sha` on newlight-app.com) with each run.
- A step that "can't be checked yet" is a fail, with the reason written down.

## Test 1: Vendor review

| # | Step | Pass when |
|---|---|---|
| 1.1 | Sign in as the firm owner on a real (non-demo) firm for the first time | The app asks to set up an authenticator app before anything else shows |
| 1.2 | Scan the code, enter a wrong code, then the right one | The wrong code is refused with a clear message; the right one opens the firm |
| 1.3 | Sign out and back in | The app asks for a 6-digit code, not setup again |
| 1.4 | Leave the app idle for 30 minutes | You are signed out |
| 1.5 | Open the vendor sheet | Every question has an answer: two-step sign-in, encryption, backups, 72-hour breach notice, data export and deletion, AI use, subprocessors |
| 1.6 | Ask for the data processing addendum | Signed-ready version exists, reviewed by counsel |

## Test 2: Exam pull

| # | Step | Pass when |
|---|---|---|
| 2.1 | Create an ad draft, approve it (two steps for Advisor and Hybrid) | Both approvers, dates and the wording are kept; the item can't be deleted |
| 2.2 | Edit a household's name, then delete a policy or account | The change log shows before and after, who and when; the deleted item shows as archived |
| 2.3 | Book a test meeting that sends a confirmation | The email (body included) is tied to the firm |
| 2.4 | Exam Export for the last 30 days | One download with approvals, emails, texts, calls, meetings, form answers, record changes, logins and the document index, each with who and when |
| 2.5 | Time the export | Under 10 minutes from opening the page |

## Test 3: Full sale

| # | Step | Pass when |
|---|---|---|
| 3.1 | Open Prospects, AI Insights and My Pipeline | Columns are the firm's own stages from Activation Meeting (4), not NewLight's 13 steps |
| 3.2 | Book a prospect through the firm's public booking link | Lead lands in the pool or the salesperson's list; confirmation sends with approved wording and a working video link |
| 3.3 | Check the discovery form | It sent automatically after booking |
| 3.4 | Move the meeting | Reschedule notice sends; old time is replaced, not duplicated |
| 3.5 | Advance through the stages | Each required record blocks the next stage until done: RIA (Form CRS delivered, agreement signed, accounts transferred); Advisor (CRS and Reg BI recommendation, account opened, funded); Hybrid (both); Insurance (quote, application, underwriting, issued, delivered) |
| 3.6 | Insurance with a Medicare lead | Scope of Appointment form signed before the meeting; disclaimer line in the script; recording consent asked |
| 3.7 | Annuity recommendation (Insurance, Hybrid) | Best-interest record on the deal (needs, options compared, disclosures) |
| 3.8 | Mark won | Onboarding form sends automatically; the person becomes a household or policyholder |
| 3.9 | Try to call a number on the do-not-call list, at 9:30 PM local, and in an unlicensed state | Each call is blocked with the reason |

## Test 4: Client book

| # | Step | Pass when |
|---|---|---|
| 4.1 | Connect Redtail or Wealthbox (test account) | Contacts, households, accounts, notes and tasks come in |
| 4.2 | Change a contact in the CRM | The app shows the change within one sync |
| 4.3 | CSV import (AgencyBloc export or any CSV) | Columns match, nothing duplicates on a second import, no SSN or full account number stored |
| 4.4 | Open Health & Reviews | Reviews due, quiet clients, birthdays, RMD at 73, Medicare at 65, renewals and lapses all show |
| 4.5 | Each alert | Has an owner and a due date; marking done is logged |

## Test 5: Team

| # | Step | Pass when |
|---|---|---|
| 5.1 | Owner invites a salesperson, an operations person and a compliance officer | Each gets an invite; each must set up two-step sign-in |
| 5.2 | Sign in as each | Each sees only what their position allows |
| 5.3 | Salesperson | Sees only their own leads, meetings and calls; no other firm's or NewLight's data |
| 5.4 | Broker-dealer reviewer (Advisor, Hybrid) | Can approve communications, sees nothing else |
| 5.5 | Owner removes a person | Their login stops working for that firm at once |

## Test 6: A month of use

| # | Step | Pass when |
|---|---|---|
| 6.1 | Seed 30 days of activity on the demo firm (or use the pilot) | Statistics, close rates and AI Insights show the firm's numbers |
| 6.2 | Open every sidebar page as owner and as salesperson | No empty page, no error, no NewLight wording (Form 1/2/3, Pay & Sign, Salesman) |
| 6.3 | Download the monthly report | Meetings, show rate, wins and cost per win match Statistics |
| 6.4 | AI Growth Advisor | Services, work and waiting-on-you items are the firm's |

## Run log

| Date | Firm type | Package | App version | Tests passed | Failures and notes |
|---|---|---|---|---|---|
| | | | | | |
