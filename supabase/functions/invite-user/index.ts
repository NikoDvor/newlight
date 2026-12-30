import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { targetIsPrivileged, securityAudit } from "../_shared/privileged.ts";
import { deliverEmail, deliverSms } from "../_shared/sendLog.ts";
import { brandedHtmlFromText, firmInviteEmail } from "../_shared/emailBrand.ts";
import { brandForClient } from "../_shared/firmBrandLookup.ts";
import { inviteSms } from "../_shared/inviteText.ts";
import { e164 } from "../_shared/meetingMessageRules.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Not authenticated" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;

    // Verify caller identity
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user: caller },
    } = await callerClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: "Not authenticated" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check caller is admin/operator
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: callerRole } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id)
      .in("role", ["admin", "operator"])
      .limit(1)
      .maybeSingle();

    // Dec 16 2026: a firm's owner or a manager (head of operations, compliance, lead advisor) invites their own
    // team into their own firm account only. They can add team members; only an owner can add another owner.
    // They can never touch NewLight staff accounts or any other firm.
    // Dec 22 2026: one rule everywhere (screen, database firm_can_manage_team, here): owner, operations, lead / senior.
    const MANAGER = /owner|lead \/ senior|operations/i;
    let firmCaller: { clientId: string; isOwner: boolean; name: string | null } | null = null;
    if (!callerRole) {
      const body0 = await req.clone().json().catch(() => ({}));
      const cid = typeof body0?.client_id === "string" ? body0.client_id : "";
      if (cid) {
        const [{ data: ownerRow }, { data: member }] = await Promise.all([
          adminClient.from("user_roles").select("id").eq("user_id", caller.id).eq("role", "client_owner").eq("client_id", cid).limit(1).maybeSingle(),
          adminClient.from("firm_team_members").select("position, full_name").eq("client_id", cid).eq("user_id", caller.id).neq("status", "removed").maybeSingle(),
        ]);
        const isOwner = !!ownerRow || /owner/i.test(String(member?.position || ""));
        if (isOwner || MANAGER.test(String(member?.position || ""))) firmCaller = { clientId: cid, isOwner, name: member?.full_name || null };
      }
    }
    if (!callerRole && firmCaller) {
      const b = await req.clone().json().catch(() => ({}));
      const okRole = b?.role === "client_team" || (b?.role === "client_owner" && firmCaller.isOwner);
      if (!okRole || b?.replace_roles) {
        return new Response(JSON.stringify({ error: "You can add team members to your own firm only" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    if (!callerRole && !firmCaller) {
      return new Response(
        JSON.stringify({ error: "Only admins and operators can invite users" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const { email, role, client_id, replace_roles, full_name: givenName, position, phone } = await req.json();
    // Dec 10 2026: branded invite emails show who it's for, their role, who invited them and when (also keeps
    // Gmail from folding a re-sent invite into "•••" because each email's text is different).
    const inviteeName = String(givenName || "").trim() || email.split("@")[0];
    const ROLE_LABEL: Record<string, string> = { admin: "Admin", operator: "Operator", marketing_staff: "Salesman", service_poc: "Service", client_owner: "Client owner", client_team: "Client team", read_only: "Read-only", project_manager: "Project manager" };

    if (!email || !role) {
      return new Response(
        JSON.stringify({ error: "Email and role are required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Only admins can assign admin or operator roles (or replace a user's roles)
    const { data: callerAdminRow } = await adminClient
      .from("user_roles").select("role").eq("user_id", caller.id).eq("role", "admin").limit(1).maybeSingle();
    const callerIsAdmin = !!callerAdminRow;
    if ((role === "admin" || role === "operator" || replace_roles === true) && !callerIsAdmin) {
      return new Response(
        JSON.stringify({ error: "Only admins can assign admin or operator roles" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Attempt to invite — handles both new and existing users robustly
    let userId: string = "";
    let inviteEmailSent = false;
    let setupLink: string | null = null;
    let alreadyExisted = false;

    // Try invite first — if user exists, this will fail with a known error
    // Derive site URL for activation redirect
    // Dec 10 2026: invites landed on newlightgen.com (the marketing site → 404). Send them to the app the admin
    // invited from (newlight-app.com or a lovable preview), never to the marketing site.
    const reqOrigin = (req.headers.get("origin") || "").replace(/\/$/, "");
    const siteUrl = /^https:\/\/((www\.)?newlight-app\.com|[\w-]+\.lovable\.app)$/.test(reqOrigin) ? reqOrigin : "https://newlight-app.com";
    const activateRedirect = `${siteUrl}/activate`;
    // Employee type shown in the email and saved as their job title (e.g. "Service" = admin access + service calendar).
    const positionLabel = String(position || "").trim().slice(0, 40) || null;
    const inviteMeta = async () => {
      const { data: me } = firmCaller ? { data: { full_name: firmCaller.name } } : await adminClient.from("employee_profiles").select("full_name").eq("user_id", caller.id).maybeSingle();
      return {
        full_name: inviteeName,
        invited_role: role,
        invited_role_label: positionLabel || ROLE_LABEL[role] || "Team member",
        invited_by_name: (me?.full_name || (firmCaller ? "Your team" : "The NewLight team")).replace(/\s*\(.*?\)\s*$/, ""),
        // Dec 26 2026 (white label): the invite email is sent in this firm's name and look.
        ...(["client_owner", "client_team"].includes(String(role)) && client_id ? { invited_client_id: client_id } : {}),
        invited_at: new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " PT",
      };
    };

    const { data: inviteData, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(email, {
        data: await inviteMeta(),
        redirectTo: activateRedirect,
      });

    if (inviteError) {
      const errMsg = inviteError.message?.toLowerCase() || "";
      const isExistingUser = errMsg.includes("already") || errMsg.includes("registered") || errMsg.includes("exists") || errMsg.includes("duplicate");

      if (isExistingUser) {
        // User exists — look them up via generateLink (reliable, no pagination)
        const { data: linkData } = await adminClient.auth.admin.generateLink({
          type: "magiclink",
          email,
        });

        if (linkData?.user?.id) {
          userId = linkData.user.id;
          alreadyExisted = true;
        } else {
          return new Response(
            JSON.stringify({ error: "User exists but could not be found for linking" }),
            {
              status: 400,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
          );
        }
      } else {
        // Invite genuinely failed — try generateLink fallback
        const { data: linkData, error: linkError } =
          await adminClient.auth.admin.generateLink({
            type: "invite",
            email,
            options: {
              data: await inviteMeta(),
            },
          });

        if (linkError || !linkData?.user?.id) {
          return new Response(
            JSON.stringify({ error: linkError?.message || inviteError.message }),
            {
              status: 400,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
          );
        }

        userId = linkData.user.id;
        setupLink = linkData.properties?.action_link || null;
      }
    } else if (inviteData?.user?.id) {
      userId = inviteData.user.id;
      inviteEmailSent = true;
    }

    if (!userId) {
      return new Response(
        JSON.stringify({ error: "Could not create or find user account" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Operators may not modify existing admin/operator accounts.
    // A firm can't pull NewLight staff (or anyone with a NewLight role) into its account.
    if (firmCaller && alreadyExisted) {
      const { data: staff } = await adminClient.from("user_roles").select("role").eq("user_id", userId).in("role", ["admin", "operator", "marketing_staff", "service_poc", "project_manager"]).limit(1);
      if ((staff ?? []).length) {
        return new Response(JSON.stringify({ error: "That email belongs to a NewLight team account. Use a different email." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    if (!callerIsAdmin && alreadyExisted && await targetIsPrivileged(adminClient, userId)) {
      return new Response(
        JSON.stringify({ error: "Only admins can modify admin or operator accounts" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Assign role — scope by client_id for client roles
    const clientRoles = ["client_owner", "client_team", "read_only"];
    const isClientRole = clientRoles.includes(role);
    const targetClientId = isClientRole ? client_id || null : null;

    if (isClientRole && targetClientId) {
      // Remove only this client's role for this user (avoid duplicates)
      await adminClient
        .from("user_roles")
        .delete()
        .eq("user_id", userId)
        .eq("client_id", targetClientId);
    } else if (!isClientRole && replace_roles === true && callerIsAdmin) {
      // Explicit role change by an admin: replace all existing roles
      await adminClient
        .from("user_roles")
        .delete()
        .eq("user_id", userId);
    }

    // Add the role (never removes other roles); skip if the user already has it
    let existingRoleQuery = adminClient.from("user_roles").select("id").eq("user_id", userId).eq("role", role);
    existingRoleQuery = targetClientId ? existingRoleQuery.eq("client_id", targetClientId) : existingRoleQuery.is("client_id", null);
    const { data: existingRole } = await existingRoleQuery.limit(1);
    const { error: roleError } = (existingRole ?? []).length > 0
      ? { error: null }
      : await adminClient
        .from("user_roles")
        .insert({
          user_id: userId,
          role,
          client_id: targetClientId,
        });

    // A signup trigger gives every brand-new auth user a default client_team role (no client). Staff invites
    // shouldn't keep it (Dec 10 2026), and neither should firm invites (Dec 29 2026, Niko): a firm person keeps only
    // the role tied to their own firm. Kept only when the role being given IS that no-firm client_team role.
    const gaveRealRole = !isClientRole || targetClientId !== null;
    if (!roleError && !alreadyExisted && gaveRealRole) {
      await adminClient.from("user_roles").delete().eq("user_id", userId).eq("role", "client_team").is("client_id", null);
    }

    // Dec 29 2026 (Niko): "Resend" for someone who was invited but never signed in. The auth system won't send a
    // second invite to an existing login, and generateLink never emails, so the resend used to say "didn't send".
    // Now: a fresh one-time sign-in link to /activate, emailed by us (firm people get the firm's designed invite).
    if (!roleError && alreadyExisted && !inviteEmailSent) {
      try {
        const { data: u } = await adminClient.auth.admin.getUserById(userId);
        if (u?.user && !u.user.last_sign_in_at) {
          const meta = await inviteMeta();
          await adminClient.auth.admin.updateUserById(userId, { user_metadata: { ...(u.user.user_metadata || {}), ...meta } });
          const { data: link } = await adminClient.auth.admin.generateLink({ type: "magiclink", email, options: { redirectTo: activateRedirect } });
          const url = link?.properties?.action_link;
          if (url) {
            const brand = targetClientId ? await brandForClient(adminClient, targetClientId) : null;
            let subject: string, html: string, text: string;
            if (brand) {
              const signInUrl = brand.domain ? `https://${brand.domain}` : brand.slug ? `https://newlight-app.com/login/${brand.slug}` : null;
              ({ subject, html, text } = firmInviteEmail({ brand, confirmationUrl: url, fullName: meta.full_name, roleLabel: meta.invited_role_label, role, invitedAt: meta.invited_at, signInUrl }));
            } else {
              subject = "Your NewLight account is ready";
              text = `${meta.invited_by_name} added you to the NewLight Command Center as ${meta.invited_role_label}.\n\nSet your password and sign in: ${url}\n\nThis link works for 24 hours.`;
              html = brandedHtmlFromText(text, { name: "NewLight", color: "#4fb0f5" });
            }
            const sent = await deliverEmail({ to: email, subject, html, text, template: "app-invite-resend", meta: { user_id: userId, role, client_id: targetClientId } });
            inviteEmailSent = sent.ok;
          }
        }
      } catch (e) {
        console.error("Invite resend failed", { message: e instanceof Error ? e.message : String(e) });
      }
    }

    if (roleError) {
      return new Response(JSON.stringify({ error: roleError.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (["admin", "operator"].includes(role) || replace_roles === true) {
      await securityAudit(adminClient, caller.id, "role_granted", {
        target_user_id: userId, target_email: email, role, replace_roles: replace_roles === true, caller_role: callerIsAdmin ? "admin" : "operator",
      });
    }

    const platformEmployeeRoles = ["admin", "marketing_staff", "service_poc"];
    if (platformEmployeeRoles.includes(role)) {
      const { error: profileError } = await adminClient
        .from("employee_profiles")
        .upsert(
          {
            user_id: userId,
            full_name: inviteeName,
            email,
            employee_role: role,
            ...(positionLabel ? { job_title: positionLabel } : role === "marketing_staff" ? { job_title: "Salesman" } : {}),
            ...(positionLabel === "Service" ? { show_on_sales_board: false, commission_eligible: false } : {}),
            status: "active",
            client_id: null, // NewLight staff are admin-owned, not in a sub-account (Dec 2026)
          },
          { onConflict: "user_id" }
        );
      if (profileError) {
        console.error("Employee profile upsert failed", { userId, email, role, message: profileError.message });
      }
    }

    // Dec 15 2026: optional text that the invite is coming (logged through deliverSms; the setup link stays in the email).
    let smsStatus: string | null = null;
    const smsTo = e164(phone);
    if (phone && !smsTo) smsStatus = "invalid phone";
    else if (smsTo) {
      let account: string | null = null;
      if (targetClientId) {
        const { data: c } = await adminClient.from("clients").select("business_name").eq("id", targetClientId).maybeSingle();
        account = c?.business_name || null;
      }
      const meta = await inviteMeta();
      const sent = await deliverSms({
        to: smsTo, template: "app-invite",
        body: inviteSms({ name: inviteeName, inviter: meta.invited_by_name, account, position: positionLabel || meta.invited_role_label, email, site: siteUrl }),
        meta: { user_id: userId, role, client_id: targetClientId },
      });
      smsStatus = sent.status;
    }

    return new Response(
      JSON.stringify({
        success: true,
        sms_status: smsStatus,
        user_id: userId,
        invite_email_sent: inviteEmailSent,
        setup_link: setupLink,
        already_existed: alreadyExisted,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
