import { motion } from "framer-motion";
import { Plus, Search, Building2, ExternalLink, Copy, UserPlus, Mail, CheckCircle2, AlertCircle, Settings, Trash2, Pause, Play, Activity, Wand2, Loader2, Zap, Phone, MessageSquare, Link2, Archive, MoreVertical, ClipboardList, Send, CreditCard, Wrench, Smartphone, Shield } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DeleteClientDialog } from "@/components/DeleteClientDialog";
import { ArchiveVault } from "@/components/admin/ArchiveVault";
import { ProspectVault } from "@/components/admin/ProspectVault";
import { LogoUploader } from "@/components/LogoUploader";
import { SendAppLinkDialog } from "@/components/admin/SendAppLinkDialog";
import { RevenueWebhookDialog } from "@/components/admin/RevenueWebhookDialog";

import { provisionWorkspaceDefaults, computeWorkspaceReadiness, type WorkspaceReadinessResult } from "@/lib/workspaceProvisioner";
import { buildAppDownloadUrl } from "@/lib/appDownloadLink";
import { seedDemoSopShell } from "@/lib/clientSopShell";
interface Client {
  id: string;
  business_name: string;
  workspace_slug: string;
  industry: string | null;
  service_package: string | null;
  status: string;
  owner_name: string | null;
  owner_email: string | null;
  owner_phone: string | null;
  preferred_contact_method: string | null;
  sms_consent: boolean | null;
  invite_status: string | null;
  email_delivery_status: string | null;
  sms_delivery_status: string | null;
  created_at: string;
  onboarding_stage: string;
  proposal_status: string;
  agreement_status: string;
  payment_status: string;
  implementation_status: string;
  has_compliance_requirements: boolean | null;
  has_sales_team: boolean | null;
}

interface ActivationInfo {
  draft_status: string;
  client_id: string;
}

interface BillingInfo {
  billing_status: string;
  client_id: string;
}

export default function AdminClients() {
  const [clients, setClients] = useState<Client[]>([]);
  const [readiness, setReadiness] = useState<Record<string, WorkspaceReadinessResult>>({});
  const [activationMap, setActivationMap] = useState<Record<string, string>>({});
  const [billingMap, setBillingMap] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [complianceOnly, setComplianceOnly] = useState(false);
  const [signedOnly, setSignedOnly] = useState(false);
  const [signedClientIds, setSignedClientIds] = useState<Set<string>>(new Set());

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [provisioning, setProvisioning] = useState<string | null>(null);
  const [inviteResult, setInviteResult] = useState<{ email: string; sent: boolean; link: string | null } | null>(null);
  const [deleteClient, setDeleteClient] = useState<{ id: string; business_name: string } | null>(null);
  const [appLinkClient, setAppLinkClient] = useState<Client | null>(null);
  const [webhookClient, setWebhookClient] = useState<{ id: string; business_name: string } | null>(null);

  
  const [form, setForm] = useState({
    business_name: "",
    owner_name: "",
    owner_email: "",
    owner_phone: "",
    notes: "",
    logo_url: "",
    has_sales_team: "" as "" | "yes" | "no",
    has_compliance_requirements: "" as "" | "yes" | "no",
  });
  const { setViewMode, setActiveClientId } = useWorkspace();
  const navigate = useNavigate();

  const fetchClients = async () => {
    const { data } = await supabase.from("clients").select("*").neq("status", "archived").order("created_at", { ascending: false });
    const list = (data ?? []) as Client[];
    setClients(list);
    // Fetch readiness, activation drafts, and billing in parallel
    const results: Record<string, WorkspaceReadinessResult> = {};
    const clientIds = list.map(c => c.id);

    const [, activationRes, billingRes, signedRes] = await Promise.all([
      Promise.all(list.map(async (c) => {
        results[c.id] = await computeWorkspaceReadiness(c.id);
      })),
      clientIds.length > 0
        ? supabase.from("activation_drafts").select("client_id, draft_status").in("client_id", clientIds).order("updated_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      clientIds.length > 0
        ? supabase.from("billing_accounts").select("client_id, billing_status").in("client_id", clientIds)
        : Promise.resolve({ data: [] }),
      clientIds.length > 0
        ? supabase.from("crm_deals").select("client_id, pay_sign_status").in("client_id", clientIds).eq("pay_sign_status", "paid_signed")
        : Promise.resolve({ data: [] }),
    ]);

    setReadiness(results);

    // Build activation map (latest draft per client)
    const aMap: Record<string, string> = {};
    for (const row of (activationRes?.data || []) as ActivationInfo[]) {
      if (!aMap[row.client_id]) aMap[row.client_id] = row.draft_status;
    }
    setActivationMap(aMap);

    // Build billing map
    const bMap: Record<string, string> = {};
    for (const row of (billingRes?.data || []) as BillingInfo[]) {
      if (!bMap[row.client_id]) bMap[row.client_id] = row.billing_status;
    }
    setBillingMap(bMap);

    // Build signed-clients set
    setSignedClientIds(new Set(((signedRes?.data || []) as { client_id: string }[]).map(r => r.client_id)));

  };

  useEffect(() => { fetchClients(); }, []);

  const [createdClient, setCreatedClient] = useState<Client | null>(null);

  const handleCreate = async () => {
    if (!form.business_name || !form.owner_name) {
      toast.error("Name and business are required");
      return;
    }
    setCreating(true);

    // Auto-generate unique slug from business name
    const baseSlug = form.business_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "client";
    let slug = baseSlug;
    for (let n = 2; n <= 50; n++) {
      const { data: existing } = await supabase
        .from("clients")
        .select("id")
        .eq("workspace_slug", slug)
        .maybeSingle();
      if (!existing) break;
      slug = `${baseSlug}-${n}`;
    }

    // 1. Create client record
    const { data, error } = await supabase.from("clients").insert({
      business_name: form.business_name,
      workspace_slug: slug,
      industry: null,
      provisional_profile: null,
      primary_location: null,
      timezone: "America/Los_Angeles",
      service_package: "enterprise",
      owner_name: form.owner_name,
      owner_email: form.owner_email,
      owner_phone: form.owner_phone,
      preferred_contact_method: "email",
      sms_consent: false,
      notes: form.notes || null,
      has_sales_team: form.has_sales_team === "yes" ? true : form.has_sales_team === "no" ? false : null,
      has_compliance_requirements: form.has_compliance_requirements === "yes" ? true : form.has_compliance_requirements === "no" ? false : null,
    }).select().single();

    if (error) {
      toast.error(`Workspace creation failed: ${error.message}`);
      setCreating(false);
      return;
    }

    if (!data) {
      toast.error("Workspace creation failed: no data returned");
      setCreating(false);
      return;
    }

    // 2. Provision workspace base resources in parallel
    const integrations = ["Google Analytics", "Google Search Console", "Google Business Profile", "Meta / Instagram", "Twilio", "Stripe", "Zoom"];
    await Promise.all([
      supabase.from("provision_queue").insert({ client_id: data.id }),
      supabase.from("client_integrations").insert(integrations.map(name => ({ client_id: data.id, integration_name: name }))),
      supabase.from("onboarding_progress").insert({ client_id: data.id }),
      supabase.from("client_branding").insert({
        client_id: data.id,
        company_name: form.business_name,
        logo_url: form.logo_url || null,
        primary_color: "#3B82F6",
        secondary_color: "#06B6D4",
        welcome_message: "Welcome to your business dashboard",
      }),
      supabase.from("client_health_scores").insert({ client_id: data.id }),
      seedDemoSopShell(data.id),
    ]);


    // 3. Full app provisioning — creates calendars, services, forms, content blocks, workspace user, billing stub, recommendations
    try {
      const result = await provisionWorkspaceDefaults(data.id, {
        industry: null,
        timezone: "America/Los_Angeles",
        skipIfExists: true,
        ownerEmail: form.owner_email,
        ownerName: form.owner_name,
      });
      if (result.provisionedItems.length > 0) {
        // provisioning succeeded silently
      }
    } catch (provErr: any) {
      toast.error(`Workspace created but full provisioning failed: ${provErr.message}`);
    }

    // 4. Auto-create auth account for client owner (only if email provided)
    if (form.owner_email) {
      try {
        const { data: inviteData, error: inviteError } = await supabase.functions.invoke("invite-user", {
          body: {
            email: form.owner_email,
            role: "client_owner",
            client_id: data.id,
          },
        });

        if (inviteError) {
          toast.error(`Workspace created but invite failed: ${inviteError.message}`);
          setInviteResult({ email: form.owner_email, sent: false, link: null });
        } else if (inviteData) {
          if (inviteData.already_existed) {
            toast.success("Workspace created! Existing user linked to this new workspace.");
            setInviteResult({ email: form.owner_email, sent: false, link: null });
          } else if (inviteData.invite_email_sent) {
            toast.success("Workspace created! Invite email sent to client.");
            setInviteResult({ email: form.owner_email, sent: true, link: null });
          } else if (inviteData.setup_link) {
            toast.success("Workspace created! Copy the setup link below for the client.");
            setInviteResult({ email: form.owner_email, sent: false, link: inviteData.setup_link });
          } else {
            toast.success("Workspace created and user account linked!");
            setInviteResult({ email: form.owner_email, sent: false, link: null });
          }
        }
      } catch (err: any) {
        toast.error(`Workspace created but invite failed: ${err.message}`);
        setInviteResult({ email: form.owner_email, sent: false, link: null });
      }
    }


    // 5. Update provision status
    await supabase.from("provision_queue").update({ provision_status: "setup_in_progress" }).eq("client_id", data.id);

    // Store created client for post-create actions
    setCreatedClient(data as Client);

    setCreating(false);
    fetchClients();
  };


  const handleResendInvite = async (client: Client) => {
    if (!client.owner_email) {
      toast.error("No owner email on file");
      return;
    }
    const { data, error } = await supabase.functions.invoke("invite-user", {
      body: { email: client.owner_email, role: "client_owner", client_id: client.id },
    });
    if (error) {
      toast.error(error.message);
      await supabase.from("clients").update({ invite_status: "invite_failed" }).eq("id", client.id);
    } else if (data?.invite_email_sent) {
      toast.success("Invite resent!");
      await supabase.from("clients").update({ invite_status: "invite_sent" }).eq("id", client.id);
    } else if (data?.setup_link) {
      navigator.clipboard.writeText(data.setup_link);
      toast.success("Setup link copied to clipboard");
      await supabase.from("clients").update({ invite_status: "access_link_generated" }).eq("id", client.id);
    } else {
      toast.success("User account already exists and is linked");
      await supabase.from("clients").update({ invite_status: "access_link_generated" }).eq("id", client.id);
    }
    fetchClients();
  };

  const copyLink = (link: string) => {
    navigator.clipboard.writeText(link);
    toast.success("Link copied!");
  };

  const copyAppLink = (client: Client) => {
    navigator.clipboard.writeText(buildAppDownloadUrl(client.workspace_slug));
    toast.success("App download link copied!");
  };

  const handleResendSms = async (client: Client) => {
    if (!client.owner_phone || !client.sms_consent) {
      toast.error("No phone number or SMS consent on file");
      return;
    }
    const { data, error } = await supabase.functions.invoke("send-handoff-message", {
      body: {
        client_id: client.id,
        business_name: client.business_name,
        owner_email: client.owner_email || "",
        owner_phone: client.owner_phone,
        preferred_contact_method: "sms",
        sms_consent: true,
        workspace_slug: client.workspace_slug,
        base_url: window.location.origin,
      },
    });
    if (error) {
      toast.error("SMS resend failed");
    } else if (data?.sms_status === "sent") {
      toast.success("SMS resent!");
      await supabase.from("clients").update({ sms_delivery_status: "sent" }).eq("id", client.id);
    } else {
      toast.error(data?.sms_error || "SMS could not be sent");
    }
    fetchClients();
  };

  const handleSendPortalInvite = async (client: Client) => {
    if (!client.owner_email) { toast.error("No owner email on file"); return; }
    const { data, error } = await supabase.functions.invoke("invite-user", {
      body: { email: client.owner_email, role: "client_owner", client_id: client.id },
    });
    const now = new Date().toISOString();
    await supabase.from("clients").update({
      portal_invite_status: "sent",
      portal_last_invited_at: now,
      portal_access_enabled: true,
    } as any).eq("id", client.id);
    await supabase.from("audit_logs").insert({
      client_id: client.id, action: "portal_invite_sent", module: "lifecycle",
      metadata: { email: client.owner_email } as any,
    });
    if (error) {
      toast.error("Invite failed, but portal access enabled. Share the link manually.");
    } else if (data?.invite_email_sent) {
      toast.success("Setup portal invite sent!");
    } else if (data?.setup_link) {
      navigator.clipboard.writeText(data.setup_link);
      toast.success("Setup link copied!");
    } else {
      toast.success("User already has access — portal enabled.");
    }
    fetchClients();
  };

  const resetForm = () => {
    setShowCreate(false);
    setInviteResult(null);
    setCreatedClient(null);
    setForm({
      business_name: "",
      owner_name: "",
      owner_email: "",
      owner_phone: "",
      notes: "",
      logo_url: "",
      has_sales_team: "",
      has_compliance_requirements: "",
    });
  };

  const openCreatedWorkspace = () => {
    if (!createdClient) return;
    setViewMode("workspace");
    setActiveClientId(createdClient.id);
    resetForm();
    navigate("/dashboard");
  };

  const openWorkspace = (client: Client) => {
    setViewMode("workspace");
    setActiveClientId(client.id);
    navigate("/dashboard");
  };

  const handleSuspend = async (client: Client) => {
    const newStatus = client.status === "suspended" ? "active" : "suspended";
    await supabase.from("clients").update({ status: newStatus }).eq("id", client.id);
    await supabase.from("audit_logs").insert({
      action: newStatus === "suspended" ? "client_suspended" : "client_unsuspended",
      client_id: client.id, module: "clients",
      metadata: { business_name: client.business_name },
    });
    toast.success(`${client.business_name} ${newStatus === "suspended" ? "suspended" : "reactivated"}`);
    fetchClients();
  };

  const handleReProvision = async (client: Client) => {
    setProvisioning(client.id);
    try {
      const result = await provisionWorkspaceDefaults(client.id, {
        industry: client.industry,
        skipIfExists: true,
      });
      if (result.provisionedItems.length > 0) {
        toast.success(`Applied starter template: ${result.provisionedItems.length} item(s) created`);
      } else {
        toast.info("Workspace already has starter content — nothing new to create");
      }
      fetchClients();
    } catch (err: any) {
      toast.error(err.message || "Provisioning failed");
    } finally {
      setProvisioning(null);
    }
  };

  const filtered = clients.filter(c =>
    c.business_name.toLowerCase().includes(search.toLowerCase()) &&
    (!complianceOnly || c.has_compliance_requirements === true) &&
    (!signedOnly || signedClientIds.has(c.id))

  );

  const onboardingStageColor = (stage: string) => {
    switch (stage) {
      case "active": return "bg-[hsla(152,60%,44%,.15)] text-[hsl(152,60%,55%)]";
      case "awaiting_payment": return "bg-[hsla(40,96%,60%,.15)] text-[hsl(40,96%,68%)]";
      case "activation": case "activation_in_progress": return "bg-[hsla(211,96%,60%,.15)] text-[hsl(var(--nl-sky))]";
      case "provisioned": case "discovery": return "bg-[hsla(270,60%,60%,.15)] text-[hsl(270,60%,68%)]";
      default: return "bg-white/5 text-white/40";
    }
  };

  const OnboardingStageCell = ({ stage }: { stage: string }) => (
    <span className={`text-[10px] px-2 py-0.5 rounded-full capitalize whitespace-nowrap ${onboardingStageColor(stage)}`}>
      {(stage || "not started").replace(/_/g, " ")}
    </span>
  );

  const statusColor = (s: string) => {
    if (s === "active") return "bg-[hsla(197,92%,68%,.15)] text-[hsl(var(--nl-sky))]";
    if (s === "provisioning") return "bg-[hsla(211,96%,60%,.15)] text-[hsl(var(--nl-neon))]";
    if (s === "setup_in_progress") return "bg-[hsla(40,96%,60%,.15)] text-[hsl(40,96%,68%)]";
    if (s === "suspended") return "bg-[hsla(0,70%,50%,.15)] text-[hsl(0,70%,68%)]";
    return "bg-white/5 text-white/40";
  };




  return (
    <div className="space-y-6">
      {/* Share onboarding link banner */}
      <div className="rounded-xl p-3 flex items-center justify-between flex-wrap gap-3" style={{
        background: "hsla(211,96%,60%,.08)",
        border: "1px solid hsla(211,96%,60%,.15)",
      }}>
        <div className="flex items-center gap-2 min-w-0">
          <ExternalLink className="h-4 w-4 text-[hsl(var(--nl-sky))] shrink-0" />
          <span className="text-sm text-white/70">Public booking page · Discovery Meeting (1):</span>
          <code className="text-xs text-white/50 truncate">{window.location.origin}/sales/book/niko-dcced0</code>
        </div>
        <Button
          size="sm"
          className="bg-white/10 hover:bg-white/20 text-white shrink-0"
          onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/sales/book/niko-dcced0`); toast.success("Booking link copied"); }}
        >
          <Copy className="h-3.5 w-3.5 mr-1" /> Copy Link
        </Button>
      </div>

      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Clients</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-sm text-white/50">{clients.length} client workspace{clients.length === 1 ? "" : "s"}</p>
            <ProspectVault />
            <ArchiveVault onRestored={fetchClients} />
          </div>
        </div>
        <Dialog open={showCreate} onOpenChange={(open) => { if (!open) resetForm(); else setShowCreate(true); }}>
          <DialogTrigger asChild>
            <Button className="bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white">
              <Plus className="h-4 w-4 mr-1" /> Create Client
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto" style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}>
            <DialogHeader>
              <DialogTitle className="text-white">Create Client Workspace</DialogTitle>
            </DialogHeader>

            {/* Invite result panel */}
            {inviteResult && (
              <div className="rounded-xl p-4 mb-2" style={{
                background: inviteResult.sent ? "hsla(160,60%,40%,.12)" : "hsla(211,96%,60%,.08)",
                border: `1px solid ${inviteResult.sent ? "hsla(160,60%,50%,.25)" : "hsla(211,96%,60%,.15)"}`,
              }}>
                {inviteResult.sent ? (
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-white">Invite email sent!</p>
                      <p className="text-xs text-white/50 mt-1">
                        A password setup email has been sent to <span className="text-white/70 font-medium">{inviteResult.email}</span>. They can set their password and log in.
                      </p>
                    </div>
                  </div>
                ) : inviteResult.link ? (
                  <div className="flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-[hsl(var(--nl-sky))] mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white">Email not configured</p>
                      <p className="text-xs text-white/50 mt-1 mb-2">
                        Share this secure setup link with <span className="text-white/70 font-medium">{inviteResult.email}</span>:
                      </p>
                      <div className="flex gap-2">
                        <Input value={inviteResult.link} readOnly className="bg-white/[0.06] border-white/10 text-white/70 text-[11px] flex-1" />
                        <Button size="sm" onClick={() => copyLink(inviteResult.link!)} className="bg-white/10 hover:bg-white/20 text-white shrink-0">
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-white">Account linked</p>
                      <p className="text-xs text-white/50 mt-1">User already exists and has been assigned to this workspace.</p>
                    </div>
                  </div>
                )}
                <div className="flex gap-2 mt-3">
                  {createdClient && (
                    <Button onClick={openCreatedWorkspace} className="flex-1 bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white">
                      <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Open Workspace
                    </Button>
                  )}
                  <Button onClick={resetForm} variant={createdClient ? "outline" : "default"} className={createdClient ? "border-white/10 text-white hover:bg-white/10" : "flex-1 bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white"}>
                    Done
                  </Button>
                </div>
              </div>
            )}

            {!inviteResult && (
              <div className="space-y-3 mt-2">
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Your name *</label>
                  <Input
                    value={form.owner_name}
                    onChange={e => setForm(prev => ({ ...prev, owner_name: e.target.value }))}
                    placeholder="John Smith"
                    className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Business *</label>
                  <Input
                    value={form.business_name}
                    onChange={e => setForm(prev => ({ ...prev, business_name: e.target.value }))}
                    placeholder="Acme Corp"
                    className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Phone</label>
                  <Input
                    type="tel"
                    value={form.owner_phone}
                    onChange={e => setForm(prev => ({ ...prev, owner_phone: e.target.value }))}
                    placeholder="(555) 123-4567"
                    className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Email</label>
                  <Input
                    type="email"
                    value={form.owner_email}
                    onChange={e => setForm(prev => ({ ...prev, owner_email: e.target.value }))}
                    placeholder="john@example.com"
                    className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30"
                  />
                </div>

                <div>
                  <label className="text-xs text-white/50 mb-1 block">Notes (optional)</label>
                  <textarea
                    value={form.notes}
                    onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                    rows={3}
                    placeholder="Anything else we should know…"
                    className="w-full rounded-md bg-white/[0.06] border border-white/10 text-white text-sm px-3 py-2 placeholder:text-white/30 resize-y"
                  />
                </div>

                <LogoUploader
                  value={form.logo_url}
                  onChange={url => setForm(prev => ({ ...prev, logo_url: url }))}
                  label="Business logo (optional)"
                  dark={true}
                />

                <div className="pt-3 border-t border-white/10">
                  <p className="text-xs font-semibold text-white/70 mb-3 uppercase tracking-wider">Modules of interest</p>
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs text-white/50 mb-1 block">Do you have a sales team?</label>
                      <select
                        value={form.has_sales_team}
                        onChange={e => setForm(prev => ({ ...prev, has_sales_team: e.target.value as "" | "yes" | "no" }))}
                        className="w-full h-10 rounded-md bg-white/[0.06] border border-white/10 text-white text-sm px-3"
                      >
                        <option value="">Select…</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-white/50 mb-1 block">Do you have compliance restrictions?</label>
                      <select
                        value={form.has_compliance_requirements}
                        onChange={e => setForm(prev => ({ ...prev, has_compliance_requirements: e.target.value as "" | "yes" | "no" }))}
                        className="w-full h-10 rounded-md bg-white/[0.06] border border-white/10 text-white text-sm px-3"
                      >
                        <option value="">Select…</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="pt-2 rounded-lg p-3 mt-1" style={{ background: "hsla(211,96%,60%,.06)", border: "1px solid hsla(211,96%,60%,.1)" }}>
                  <div className="flex items-center gap-2 text-xs text-white/60">
                    <UserPlus className="h-3.5 w-3.5 text-[hsl(var(--nl-sky))]" />
                    <span>A login account will be created automatically if you provide an email.</span>
                  </div>
                </div>

                <Button onClick={handleCreate} disabled={creating} className="w-full bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white mt-2">
                  {creating ? "Creating Workspace..." : "Create Workspace & Send Invite"}
                </Button>
              </div>
            )}

          </DialogContent>
        </Dialog>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative max-w-sm flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search clients..."
            className="pl-9 bg-white/[0.06] border-white/10 text-white placeholder:text-white/30"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setComplianceOnly(v => !v)}
          className={`h-10 border-white/10 gap-1.5 ${complianceOnly ? "bg-[hsla(40,96%,60%,.15)] text-[hsl(40,96%,68%)] border-[hsla(40,96%,60%,.35)]" : "bg-white/[0.04] text-white/60"}`}
        >
          <Shield className="h-3.5 w-3.5" />
          {complianceOnly ? "Compliance clients only" : "Compliance filter"}
          <span className="ml-1 text-[10px] opacity-70">
            ({clients.filter(c => c.has_compliance_requirements).length})
          </span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSignedOnly(v => !v)}
          className={`h-10 border-white/10 gap-1.5 ${signedOnly ? "bg-[hsla(152,60%,44%,.15)] text-[hsl(152,60%,55%)] border-[hsla(152,60%,44%,.35)]" : "bg-white/[0.04] text-white/60"}`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Signed clients only
          <span className="ml-1 text-[10px] opacity-70">
            ({clients.filter(c => signedClientIds.has(c.id)).length})
          </span>
        </Button>

      </div>

      <Card className="border-0 bg-white/[0.04] backdrop-blur-sm overflow-hidden" style={{ borderColor: "hsla(211,96%,60%,.08)" }}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/[0.06]">
                {["Client Name", "Industry", "Readiness", "Onboarding", "Onboarding Prep (2)", "Payment", "Impl.", "Status", "Owner", ""].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[10px] text-white/40 uppercase tracking-wider font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((c, i) => (
                <motion.tr
                  key={c.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.03 }}
                  className="border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Building2 className="h-4 w-4 text-[hsl(var(--nl-sky))]" />
                      <button
                        onClick={() => navigate(`/admin/clients/${c.id}`)}
                        className="text-white font-medium hover:text-[hsl(var(--nl-sky))] hover:underline text-left transition-colors"
                        title="View full profile"
                      >
                        {c.business_name}
                      </button>

                      {c.has_compliance_requirements && (
                        <Badge className="bg-[hsla(40,96%,60%,.15)] text-[hsl(40,96%,68%)] border-[hsla(40,96%,60%,.35)] text-[9px] font-medium gap-1 h-5 px-1.5">
                          <Shield className="h-2.5 w-2.5" /> Compliance
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-white/60">{c.industry || "—"}</td>
                  <td className="px-4 py-3">
                    {readiness[c.id] ? (
                      <div className="flex items-center gap-2 min-w-[100px]">
                        <Progress value={readiness[c.id].percentage} className="h-1.5 flex-1" />
                        <span className="text-[10px] text-white/50 shrink-0">{readiness[c.id].percentage}%</span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-white/30">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <OnboardingStageCell stage={c.onboarding_stage} />
                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const s = activationMap[c.id];
                      if (!s || s === "not_started") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/30">Not Started</span>;
                      if (s === "in_progress") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(40,96%,60%,.15)] text-[hsl(40,96%,68%)]">In Progress</span>;
                      if (s === "submitted") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(211,96%,60%,.15)] text-[hsl(var(--nl-sky))]">Submitted</span>;
                      if (s === "activated") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(152,60%,44%,.15)] text-[hsl(152,60%,55%)]">Activated</span>;
                      return <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/30 capitalize">{s.replace(/_/g, " ")}</span>;
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const p = c.payment_status;
                      if (p === "paid") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(152,60%,44%,.15)] text-[hsl(152,60%,55%)]">Paid</span>;
                      if (p === "pending") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(40,96%,60%,.15)] text-[hsl(40,96%,68%)]">Pending</span>;
                      if (p === "failed") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(0,70%,50%,.15)] text-[hsl(0,70%,68%)]">Failed</span>;
                      return <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/30">Unpaid</span>;
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const im = c.implementation_status;
                      if (im === "complete") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(152,60%,44%,.15)] text-[hsl(152,60%,55%)]">Complete</span>;
                      if (im === "in_progress") return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(211,96%,60%,.15)] text-[hsl(var(--nl-sky))]">In Progress</span>;
                      if (["waiting_on_client", "access_requested"].includes(im)) return <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(40,96%,60%,.15)] text-[hsl(40,96%,68%)] capitalize">{String(im).replace(/_/g, " ")}</span>;
                      return <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/30 capitalize">{im ? String(im).replace(/_/g, " ") : "Not started"}</span>;
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full capitalize ${statusColor(c.status)}`}>{(c.status || "unknown").replace(/_/g, " ")}</span>
                      {c.onboarding_stage === "active" && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[hsla(152,60%,44%,.15)] text-[hsl(152,60%,55%)]">Live</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <span className="text-white/60">{c.owner_name || "—"}</span>
                      {c.owner_email && <p className="text-[10px] text-white/30">{c.owner_email}</p>}
                      {c.owner_phone && (
                        <p className="text-[10px] text-white/25 flex items-center gap-1 mt-0.5">
                          <Phone className="h-2.5 w-2.5" />{c.owner_phone}
                        </p>
                      )}
                      <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                        {c.preferred_contact_method && c.preferred_contact_method !== "email" && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-white/30 flex items-center gap-0.5">
                            <MessageSquare className="h-2 w-2" />{c.preferred_contact_method}
                          </span>
                        )}
                        {c.invite_status && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded ${
                            c.invite_status === "invite_sent" ? "bg-emerald-500/10 text-emerald-400" :
                            c.invite_status === "invite_failed" ? "bg-red-500/10 text-red-400" :
                            c.invite_status === "access_link_generated" ? "bg-blue-500/10 text-blue-400" :
                            "bg-white/5 text-white/30"
                          }`}>
                            {c.invite_status.replace(/_/g, " ")}
                          </span>
                        )}
                        {c.email_delivery_status && c.email_delivery_status !== "not_attempted" && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded flex items-center gap-0.5 ${
                            c.email_delivery_status === "sent" ? "bg-emerald-500/10 text-emerald-400" :
                            c.email_delivery_status === "failed" ? "bg-red-500/10 text-red-400" :
                            "bg-white/5 text-white/30"
                          }`}>
                            <Mail className="h-2 w-2" />{c.email_delivery_status === "not_configured" ? "no email" : c.email_delivery_status}
                          </span>
                        )}
                        {c.sms_delivery_status && c.sms_delivery_status !== "not_attempted" && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded flex items-center gap-0.5 ${
                            c.sms_delivery_status === "sent" ? "bg-emerald-500/10 text-emerald-400" :
                            c.sms_delivery_status === "failed" ? "bg-red-500/10 text-red-400" :
                            "bg-white/5 text-white/30"
                          }`}>
                            <MessageSquare className="h-2 w-2" />{c.sms_delivery_status === "not_configured" ? "no sms" : c.sms_delivery_status}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  
                   <td className="px-4 py-3">
                     <div className="flex items-center gap-1 justify-end">
                      {c.onboarding_stage !== "active" ? (
                        <button onClick={() => navigate(`/admin/clients/${c.id}/activate`)} className="p-1.5 rounded-lg hover:bg-emerald-500/10 transition-colors" title="Activate Client">
                          <Zap className="h-3.5 w-3.5 text-emerald-400 hover:text-emerald-300" />
                        </button>
                      ) : (
                        <button onClick={() => openWorkspace(c)} className="p-1.5 rounded-lg hover:bg-emerald-500/10 transition-colors" title="Open Workspace (Active)">
                          <Activity className="h-3.5 w-3.5 text-emerald-400 hover:text-emerald-300" />
                        </button>
                      )}
                      <button onClick={() => openWorkspace(c)} className="p-1.5 rounded-lg hover:bg-white/[0.06] transition-colors" title="Open workspace">
                        <ExternalLink className="h-3.5 w-3.5 text-[hsl(var(--nl-sky))]" />
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="p-1.5 rounded-lg hover:bg-white/[0.06] transition-colors" title="More actions">
                            <MoreVertical className="h-3.5 w-3.5 text-white/40" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-[hsl(218,35%,12%)] border-white/10 text-white min-w-[180px]">
                          <DropdownMenuItem onClick={() => navigate(`/admin/clients/${c.id}`)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Building2 className="h-3.5 w-3.5" /> View Full Profile
                          </DropdownMenuItem>

                          <DropdownMenuItem onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/w/${c.workspace_slug}`); toast.success("Workspace link copied!"); }} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Copy className="h-3.5 w-3.5" /> Copy Workspace Link
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => copyAppLink(c)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Smartphone className="h-3.5 w-3.5" /> Copy App Download Link
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setAppLinkClient(c)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Send className="h-3.5 w-3.5" /> Send App Link
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/auth?redirect=/setup-portal`); toast.success("Setup portal link copied!"); }} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Link2 className="h-3.5 w-3.5" /> Copy Setup Portal Link
                          </DropdownMenuItem>
                          {c.payment_status === "paid" && c.owner_email && (
                            <DropdownMenuItem onClick={() => handleSendPortalInvite(c)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                              <Send className="h-3.5 w-3.5" /> Send Setup Invite
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator className="bg-white/10" />
                          {c.owner_email && (
                            <DropdownMenuItem onClick={() => handleResendInvite(c)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                              <Mail className="h-3.5 w-3.5" /> Resend Invite
                            </DropdownMenuItem>
                          )}
                          {c.owner_phone && c.sms_consent && (
                            <DropdownMenuItem onClick={() => handleResendSms(c)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                              <MessageSquare className="h-3.5 w-3.5" /> Resend SMS
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => handleReProvision(c)} disabled={provisioning === c.id} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Wand2 className="h-3.5 w-3.5" /> Re-run Starter Template
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/admin/clients/${c.id}/activate`)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Settings className="h-3.5 w-3.5" /> Master Setup Form
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/admin/clients/${c.id}/lifecycle`)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <ClipboardList className="h-3.5 w-3.5" /> Lifecycle & Setup
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/admin/clients/${c.id}/close`)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <CreditCard className="h-3.5 w-3.5" /> Close Center
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/admin/clients/${c.id}/implementation`)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Wrench className="h-3.5 w-3.5" /> Implementation
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/admin/clients/${c.id}/handoff`)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Handoff Checklist
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setWebhookClient({ id: c.id, business_name: c.business_name })} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-white cursor-pointer">
                            <Link2 className="h-3.5 w-3.5" /> Revenue Webhook
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="bg-white/10" />

                          <DropdownMenuItem onClick={() => handleSuspend(c)} className="text-xs gap-2 focus:bg-white/[0.06] focus:text-yellow-400 cursor-pointer">
                            {c.status === "suspended" ? <Play className="h-3.5 w-3.5 text-emerald-400" /> : <Pause className="h-3.5 w-3.5 text-yellow-400" />}
                            {c.status === "suspended" ? "Reactivate" : "Suspend"}
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDeleteClient({ id: c.id, business_name: c.business_name })} className="text-xs gap-2 focus:bg-red-500/10 focus:text-red-400 text-red-400 cursor-pointer">
                            <Trash2 className="h-3.5 w-3.5" /> Archive / Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </motion.tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={10} className="text-center py-12 text-white/30">No clients found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <DeleteClientDialog
        open={!!deleteClient}
        onOpenChange={(open) => { if (!open) setDeleteClient(null); }}
        client={deleteClient}
        onComplete={fetchClients}
      />

      <SendAppLinkDialog
        client={appLinkClient}
        open={!!appLinkClient}
        onOpenChange={(open) => { if (!open) setAppLinkClient(null); }}
        onSent={fetchClients}
      />

      <RevenueWebhookDialog
        client={webhookClient}
        open={!!webhookClient}
        onOpenChange={(open) => { if (!open) setWebhookClient(null); }}
      />


    </div>
  );
}
