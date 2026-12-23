# Moving NewLight off Lovable

Goal: the same app (same admin pages, same layout, same data) running on our own Supabase + Vercel, with no Lovable credits.
Everything below is already in the repo and switched off. Nothing changes on the live app until the steps are done.

## What the repo now has

| Piece | File | Off Lovable it uses |
|---|---|---|
| AI calls (9 functions) | `supabase/functions/_shared/aiGateway.ts` | `AI_BASE_URL` + `AI_API_KEY` (e.g. OpenRouter, same model names) |
| Texts (7 places) | `supabase/functions/_shared/twilioGateway.ts` | `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` (direct to Twilio) |
| Login emails | `auth-email-hook` | `SEND_EMAIL_HOOK_SECRET` (Supabase "Send Email" hook) |
| Email queue sending | `process-email-queue` | `EMAIL_SENDER=resend` + `RESEND_API_KEY` |
| Database changes | `scripts/apply-migrations.mjs` | merges both migration folders by time, records them in `_nl_applied_migrations` |
| Backend deploys | `.github/workflows/deploy-backend.yml` | runs on push once `SUPABASE_PROJECT_REF` is set |
| Website | `vercel.json` | Vercel builds `dist` from GitHub |

When none of those secrets are set, every function behaves exactly as it does on Lovable today.

## Niko's steps (about 20 minutes, keys go in yourself, never in chat)

1. **Supabase**: create an account → New project (Pro plan, region US West). Note the project ref (the part before `.supabase.co`).
2. **Supabase access token**: Account → Access Tokens → new token.
3. **GitHub** (NikoDvor/newlight → Settings → Secrets and variables → Actions):
   - Secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_URL` (Supabase → Connect → Session pooler URI, with the DB password).
   - Variables: `SUPABASE_ANON_KEY` (Supabase → Project Settings → API keys → anon/publishable). Set `SUPABASE_PROJECT_REF` **last**: it switches the deploy on.
4. **Vercel**: sign up with GitHub → Import `NikoDvor/newlight` → Environment variables:
   `VITE_SUPABASE_URL` (`https://<ref>.supabase.co`), `VITE_SUPABASE_PUBLISHABLE_KEY` (anon key), `VITE_SUPABASE_PROJECT_ID` (`<ref>`) → Deploy.
5. **Function secrets** (Supabase → Edge Functions → Secrets). Copy the values from where they live today (Stripe, Twilio, Resend, Zoom, Google dashboards):
   `APP_URL`, `APP_BASE_URL`, `SITE_URL` (`https://newlight-app.com`), `CRON_SECRET`, `ATTRIBUTION_CRON_KEY`, `TRACK_CALL_SECRET`,
   `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET_2`,
   `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `RESEND_API_KEY`, `EMAIL_SENDER=resend`, `AI_BASE_URL`, `AI_API_KEY`,
   `AI_VIS_OPENAI_MODEL`, `AI_VIS_GEMINI_MODEL`, `AI_VIS_ANTHROPIC_MODEL`, `PAGESPEED_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
   `GSC_STATE_SECRET`, `ZOOM_*` (all eight), `SMTP_*` if used.
6. **Vault secret for scheduled jobs**: SQL editor → `select vault.create_secret('<same value as CRON_SECRET>', 'NL_BILLING_CRON_SECRET');`
7. **Login emails**: Authentication → Hooks → Send Email → HTTP → `https://<ref>.supabase.co/functions/v1/auth-email-hook` → copy its secret into the function secret `SEND_EMAIL_HOOK_SECRET`. Authentication → URL configuration → Site URL `https://newlight-app.com`.
8. **Resend**: verify the `notify.newlightgen.com` domain (DNS records Resend shows).

## On hold (Dec 22 2026, Niko): staying on Lovable for now

Nothing below is live. The app keeps running on Lovable Cloud. The copy project vpxmcmapkqdcoweulfcq was DELETED Dec 22 2026 (Niko); if resumed, create a new project and rebuild from docs/migration + a fresh data copy. Done so far on the new project: Site URL newlight-app.com + redirect, GitHub variable SUPABASE_ANON_KEY. Not done: access token, hosting (Cloudflare Pages free vs Vercel Pro), function secrets. Resend: newlightgen.com is verified in a different Resend team (the one the live app uses); reuse that team's key, never claim the domain in a new team. A stale pending claim sits in the "nikolasdvortcsak" Resend team; leave it unverified. If resumed, re-copy all data first (the copy is from Dec 22).

## Status (Dec 22 2026)

New project: `vpxmcmapkqdcoweulfcq` (Supabase org NikoDvor, Pro). Done:
- Schema imported from the live database export (`docs/migration/`): 351 tables, 298 functions, 890 policies, 30 scheduled jobs (all OFF).
- All 238,320 rows copied and counted table by table, plus 6 logins (passwords kept) and their identities. Sequences set.
- Vault: this project's own service-role key and a new cron secret (set server-side, never seen in chat).
- Files: 75 of 76 logos copied. 11 private files (signed agreements, firm vault, one recording) + 1 logo still to copy (needs an admin signed in to the old app).
- Repo migrations baselined (`_nl_applied_migrations`), so the deploy workflow won't re-run old files.
- A temporary `nl-import` function is deployed; delete it after cutover.
At cutover: freeze changes, copy the data again (rows changed after Dec 22 must come over), then switch.

## Claude's steps

1. Run the deploy (GitHub Actions → Deploy backend → Run). It builds the schema (419 migrations) and deploys all functions.
2. Copy data out of Lovable Cloud (needs it **unpaused**) and into the new database, table by table, plus storage files (`firm-vault` and the other buckets).
3. Users: try to copy `auth.users` with password hashes. If Lovable Cloud won't give them up, everyone resets their password once (few real users today).
4. Point Stripe, Twilio and Zoom webhooks at the new function URLs.
5. Test everything on the Vercel address (`*.vercel.app`): admin login, Activation Meeting (4), a demo firm per type, texts, emails, AI.
6. Cutover: freeze changes, copy the last data, switch the `newlight-app.com` DNS to Vercel (~30 min).

## Known gaps

- **Unsubscribe page**: Lovable's email service hosted the one-click unsubscribe for marketing emails. Off Lovable only login and transactional email goes through Resend until we build our own unsubscribe page.
- **Lovable editor**: after the move, Lovable's editor no longer controls the live app. Builds come from GitHub only.
- `generate-website-brief` still makes a "build in Lovable" link for client websites. That's a feature, not a dependency.
