import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { parseEmailWebhookPayload } from 'npm:@lovable.dev/email-js'
import { WebhookError, verifyWebhookRequest } from 'npm:@lovable.dev/webhooks-js'
import { createClient } from 'npm:@supabase/supabase-js@2.119.2'
import { Webhook } from 'npm:standardwebhooks@1.0.0'
import { brandHtml, brandText, firmInviteEmail } from '../_shared/emailBrand.ts'
import { brandForClient, brandForUser, type FirmEmailBrand } from '../_shared/firmBrandLookup.ts'
import { SignupEmail } from '../_shared/email-templates/signup.tsx'
import { InviteEmail } from '../_shared/email-templates/invite.tsx'
import { MagicLinkEmail } from '../_shared/email-templates/magic-link.tsx'
import { RecoveryEmail } from '../_shared/email-templates/recovery.tsx'
import { EmailChangeEmail } from '../_shared/email-templates/email-change.tsx'
import { ReauthenticationEmail } from '../_shared/email-templates/reauthentication.tsx'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-lovable-signature, x-lovable-timestamp, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

const EMAIL_SUBJECTS: Record<string, string> = {
  signup: 'Confirm your NewLight email',
  invite: 'Your NewLight account is ready',
  magiclink: 'Your NewLight sign-in link',
  recovery: 'Reset your NewLight password',
  email_change: 'Confirm your new NewLight email',
  reauthentication: 'Your NewLight verification code',
}

// Template mapping
const EMAIL_TEMPLATES: Record<string, React.ComponentType<any>> = {
  signup: SignupEmail,
  invite: InviteEmail,
  magiclink: MagicLinkEmail,
  recovery: RecoveryEmail,
  email_change: EmailChangeEmail,
  reauthentication: ReauthenticationEmail,
}

// Configuration
const SITE_NAME = "NewLight"
const SENDER_DOMAIN = "notify.newlightgen.com"
const ROOT_DOMAIN = "newlightgen.com"
const FROM_DOMAIN = "newlightgen.com" // Domain shown in From address (may be root or sender subdomain)

// Invite details set by the invite-user function on the new account (full_name, invited_role_label,
// invited_by_name, invited_at). The auth event carries no metadata, so read it from the account.
// Any failure returns {} and the invite email falls back to generic wording.
function cleanMeta(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const t = v.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80)
  return t || undefined
}

async function lookupUserMetadata(email: string): Promise<Record<string, unknown>> {
  try {
    const res = await fetch(
      `${Deno.env.get('SUPABASE_URL')}/auth/v1/admin/users?filter=${encodeURIComponent(email)}&per_page=20`,
      {
        headers: {
          apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
          Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
        },
        signal: AbortSignal.timeout(4000),
      }
    )
    if (!res.ok) {
      console.warn('Invite metadata lookup failed', { status: res.status })
      return {}
    }
    const body = await res.json()
    const users: any[] = Array.isArray(body?.users) ? body.users : []
    const match = users.find((u) => (u?.email || '').toLowerCase() === email.toLowerCase())
    return { ...((match?.user_metadata as Record<string, unknown>) || {}), __user_id: match?.id || null }
  } catch (error) {
    console.warn('Invite metadata lookup errored', { message: error instanceof Error ? error.message : String(error) })
    return {}
  }
}

function pacificNow(): string {
  return (
    new Date().toLocaleString('en-US', {
      timeZone: 'America/Los_Angeles',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }) + ' PT'
  )
}

function redactEmail(email: string | null | undefined): string {
  if (!email) return '***'
  const [localPart, domain] = email.split('@')
  if (!localPart || !domain) return '***'
  return `${localPart[0]}***@${domain}`
}

// Sample data for preview mode ONLY (not used in actual email sending).
// URLs are baked in at scaffold time from the project's real data.
// The sample email uses a fixed placeholder (RFC 6761 .test TLD) so the Go backend
// can always find-and-replace it with the actual recipient when sending test emails,
// even if the project's domain has changed since the template was scaffolded.
const SAMPLE_PROJECT_URL = "https://newlight.lovable.app"
const SAMPLE_EMAIL = "user@example.test"
const SAMPLE_DATA: Record<string, object> = {
  signup: {
    siteName: SITE_NAME,
    siteUrl: SAMPLE_PROJECT_URL,
    recipient: SAMPLE_EMAIL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  magiclink: {
    siteName: SITE_NAME,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  recovery: {
    siteName: SITE_NAME,
    confirmationUrl: SAMPLE_PROJECT_URL,
    requestedAt: 'Dec 10, 11:45 AM PT',
  },
  invite: {
    siteName: SITE_NAME,
    siteUrl: SAMPLE_PROJECT_URL,
    confirmationUrl: SAMPLE_PROJECT_URL,
    fullName: 'Alex Rivera',
    roleLabel: 'Salesman',
    invitedByName: 'Niko Dvortcsak',
    invitedAt: 'Dec 10, 11:45 AM PT',
  },
  email_change: {
    siteName: SITE_NAME,
    oldEmail: SAMPLE_EMAIL,
    email: SAMPLE_EMAIL,
    newEmail: SAMPLE_EMAIL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  reauthentication: {
    token: '123456',
  },
}

// Preview endpoint handler - returns rendered HTML without sending email
async function handlePreview(req: Request): Promise<Response> {
  const previewCorsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: previewCorsHeaders })
  }

  const apiKey = Deno.env.get('LOVABLE_API_KEY')
  const authHeader = req.headers.get('Authorization')

  if (!apiKey || authHeader !== `Bearer ${apiKey}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let type: string
  try {
    const body = await req.json()
    type = body.type
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Invalid JSON in request body' }), {
      status: 400,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const EmailTemplate = EMAIL_TEMPLATES[type]

  if (!EmailTemplate) {
    return new Response(JSON.stringify({ error: `Unknown email type: ${type}` }), {
      status: 400,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const sampleData = SAMPLE_DATA[type] || {}
  const html = await renderAsync(React.createElement(EmailTemplate, sampleData))

  return new Response(html, {
    status: 200,
    headers: { ...previewCorsHeaders, 'Content-Type': 'text/html; charset=utf-8' },
  })
}

// Webhook handler - verifies signature and sends email
async function handleWebhook(req: Request): Promise<Response> {
  // Dec 22 2026: on our own Supabase (no Lovable) the auth system calls this as a standard "Send Email" hook.
  // SEND_EMAIL_HOOK_SECRET set → verify that hook's signature and turn its payload into the shape below.
  const hookSecret = Deno.env.get('SEND_EMAIL_HOOK_SECRET')
  if (hookSecret) {
    let mapped: any
    try { mapped = await verifySupabaseHook(req, hookSecret) } catch (e) {
      console.error('Invalid auth hook signature', { error: (e as Error)?.message })
      return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
    return await renderAndQueue(mapped, mapped.run_id)
  }
  const apiKey = Deno.env.get('LOVABLE_API_KEY')

  if (!apiKey) {
    console.error('LOVABLE_API_KEY not configured')
    return new Response(
      JSON.stringify({ error: 'Server configuration error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  // Verify signature + timestamp, then parse payload.
  let payload: any
  let run_id = ''
  try {
    const verified = await verifyWebhookRequest({
      req,
      secret: apiKey,
      parser: parseEmailWebhookPayload,
    })
    payload = verified.payload
    run_id = payload.run_id
  } catch (error) {
    if (error instanceof WebhookError) {
      switch (error.code) {
        case 'invalid_signature':
        case 'missing_timestamp':
        case 'invalid_timestamp':
        case 'stale_timestamp':
          console.error('Invalid webhook signature', { error: error.message })
          return new Response(JSON.stringify({ error: 'Invalid signature' }), {
            status: 401,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        case 'invalid_payload':
        case 'invalid_json':
          console.error('Invalid webhook payload', { error: error.message })
          return new Response(
            JSON.stringify({ error: 'Invalid webhook payload' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
      }
    }

    console.error('Webhook verification failed', { error })
    return new Response(
      JSON.stringify({ error: 'Invalid webhook payload' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  if (!run_id) {
    console.error('Webhook payload missing run_id')
    return new Response(
      JSON.stringify({ error: 'Invalid webhook payload' }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  }

  if (payload.version !== '1') {
    console.error('Unsupported payload version', { version: payload.version, run_id })
    return new Response(
      JSON.stringify({ error: `Unsupported payload version: ${payload.version}` }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  }

  return await renderAndQueue(payload, run_id)
}

async function renderAndQueue(payload: any, run_id: string): Promise<Response> {
  // The email action type is in payload.data.action_type (e.g., "signup", "recovery")
  // payload.type is the hook event type ("auth")
  const emailType = payload.data.action_type
  console.log('Received auth event', { emailType, email_redacted: redactEmail(payload.data.email), run_id })

  const EmailTemplate = EMAIL_TEMPLATES[emailType]
  if (!EmailTemplate) {
    console.error('Unknown email type', { emailType, run_id })
    return new Response(
      JSON.stringify({ error: `Unknown email type: ${emailType}` }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  let subject = EMAIL_SUBJECTS[emailType] || 'Notification'
  let extraProps: Record<string, string | undefined> = {}
  if (emailType === 'invite') {
    const meta = await lookupUserMetadata(payload.data.email)
    const fullName = cleanMeta(meta.full_name)
    extraProps = {
      fullName,
      roleLabel: cleanMeta(meta.invited_role_label),
      invitedByName: cleanMeta(meta.invited_by_name),
      invitedAt: cleanMeta(meta.invited_at),
    }
    if (fullName) subject = `${fullName}, your NewLight account is ready`
  } else if (emailType === 'recovery') {
    extraProps = { requestedAt: pacificNow() }
  }

  // Build template props from payload.data (HookData structure).
  // confirmationUrl is passed through exactly as the auth system provides it.
  const templateProps = {
    ...extraProps,
    siteName: SITE_NAME,
    siteUrl: `https://${ROOT_DOMAIN}`,
    recipient: payload.data.email,
    confirmationUrl: payload.data.url,
    token: payload.data.token,
    email: payload.data.email,
    oldEmail: payload.data.old_email,
    newEmail: payload.data.new_email,
  }

  // Render React Email to HTML and plain text
  let html = await renderAsync(React.createElement(EmailTemplate, templateProps))
  let text = await renderAsync(React.createElement(EmailTemplate, templateProps), {
    plainText: true,
  })

  // Dec 26 2026 (Niko, white label): a firm's people get the email in the firm's name, logo and color.
  let firmBrand: FirmEmailBrand | null = null
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const meta = await lookupUserMetadata(payload.data.email)
    firmBrand = meta.invited_client_id ? await brandForClient(db, String(meta.invited_client_id)) : await brandForUser(db, (meta.__user_id as string) || null)
  } catch (e) {
    console.warn('Firm brand lookup failed', { message: e instanceof Error ? e.message : String(e) })
  }
  if (firmBrand && emailType === 'invite') {
    // Dec 29 2026 (Niko): a firm person's invite is its own designed email in the firm's look.
    const meta = await lookupUserMetadata(payload.data.email)
    const signInUrl = firmBrand.domain ? `https://${firmBrand.domain}` : firmBrand.slug ? `https://newlight-app.com/login/${firmBrand.slug}` : null
    const inv = firmInviteEmail({ brand: firmBrand, confirmationUrl: payload.data.url, fullName: extraProps.fullName, roleLabel: extraProps.roleLabel,
      role: cleanMeta(meta.invited_role), invitedAt: extraProps.invitedAt, signInUrl })
    html = inv.html
    text = inv.text
    subject = inv.subject
  } else if (firmBrand) {
    html = brandHtml(html, firmBrand)
    text = brandText(text, firmBrand)
    subject = brandText(subject, firmBrand)
  }

  // Enqueue email for async processing by the dispatcher (process-email-queue).
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  const messageId = crypto.randomUUID()

  // Log pending BEFORE enqueue so we have a record even if enqueue crashes
  await supabase.from('email_send_log').insert({
    message_id: messageId,
    template_name: emailType,
    recipient_email: payload.data.email,
    status: 'pending',
  })

  const { error: enqueueError } = await supabase.rpc('enqueue_email', {
    queue_name: 'auth_emails',
    payload: {
      run_id,
      message_id: messageId,
      to: payload.data.email,
      from: `${(firmBrand?.name || SITE_NAME).replace(/["<>\r\n]/g, '')} <noreply@${FROM_DOMAIN}>`,
      sender_domain: SENDER_DOMAIN,
      subject,
      html,
      text,
      purpose: 'transactional',
      label: emailType,
      queued_at: new Date().toISOString(),
    },
  })

  if (enqueueError) {
    console.error('Failed to enqueue auth email', {
      code: enqueueError.code,
      message: enqueueError.message,
      run_id,
      emailType,
    })
    await supabase.from('email_send_log').insert({
      message_id: messageId,
      template_name: emailType,
      recipient_email: payload.data.email,
      status: 'failed',
      error_message: 'Failed to enqueue email',
    })
    return new Response(JSON.stringify({ error: 'Failed to enqueue email' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  console.log('Auth email enqueued', { emailType, email_redacted: redactEmail(payload.data.email), run_id })

  return new Response(
    JSON.stringify({ success: true, queued: true }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  )
}


// Supabase "Send Email" hook (Standard Webhooks). Secret looks like "v1,whsec_<base64>".
async function verifySupabaseHook(req: Request, secret: string): Promise<any> {
  const body = await req.text()
  const wh = new Webhook(secret.replace(/^v1,whsec_/, ''))
  const h = Object.fromEntries(req.headers)
  const { user, email_data } = wh.verify(body, h) as any
  const base = Deno.env.get('SUPABASE_URL')
  const verifyUrl = (hash: string) => `${base}/auth/v1/verify?token=${encodeURIComponent(hash)}&type=${encodeURIComponent(email_data.email_action_type)}&redirect_to=${encodeURIComponent(email_data.redirect_to || email_data.site_url || '')}`
  const type = email_data.email_action_type === 'email_change' ? 'email_change' : email_data.email_action_type
  return {
    run_id: crypto.randomUUID(),
    version: '1',
    data: {
      action_type: type,
      email: user.email,
      url: verifyUrl(email_data.token_hash),
      token: email_data.token,
      old_email: type === 'email_change' ? user.email : undefined,
      new_email: type === 'email_change' ? user.new_email : undefined,
    },
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url)

  // Handle CORS preflight for main endpoint
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  // Route to preview handler for /preview path
  if (url.pathname.endsWith('/preview')) {
    return handlePreview(req)
  }

  // Main webhook handler
  try {
    return await handleWebhook(req)
  } catch (error) {
    console.error('Webhook handler error:', error)
    const message = error instanceof Error ? error.message : 'Unknown error'
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
