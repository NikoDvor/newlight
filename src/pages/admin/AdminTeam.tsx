import { PasswordRules } from "@/components/auth/PasswordRules";
import { PASSWORD_HINT, passwordProblemFull } from "@/lib/passwordRules";
import { motion } from "framer-motion";
import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import RepOnboarding from "@/components/admin/RepOnboarding";
import RepPaperwork from "@/components/admin/RepPaperwork";
import { Eye, EyeOff, UserPlus, UserRoundPlus, Trash2, Send, Activity, ChevronDown, Users, AlertTriangle, CalendarPlus, Pencil, Phone } from "lucide-react";
import { SendAppLinkDialog } from "@/components/admin/SendAppLinkDialog";
import { EmployeeStatsDialog } from "@/components/admin/EmployeeStatsDialog";
import { Badge } from "@/components/ui/badge";

interface ClientOption {
  id: string;
  business_name: string;
  workspace_slug: string | null;
  owner_name: string | null;
  owner_email: string | null;
  owner_phone: string | null;
  sms_consent: boolean | null;
}

interface UserRow {
  key: string;             // unique per (user_id, client_id|platform)
  user_id: string;
  full_name: string;
  email: string;
  role: string;
  role_id: string | null;  // user_roles.id (for removal)
  client_id: string | null;
  status: "active" | "suspended";
}

interface WorkspaceGroupData {
  id: string;
  name: string;
  users: UserRow[];
}

const PLATFORM_KEY = "__platform__";

export default function AdminTeam() {
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [groups, setGroups] = useState<WorkspaceGroupData[]>([]);
  const [loading, setLoading] = useState(false);
  const [missingRoleProfiles, setMissingRoleProfiles] = useState<{ user_id: string; full_name: string; email: string }[]>([]);

  // Invite dialog
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState("client_owner");
  const [inviteClientId, setInviteClientId] = useState("");

  // Manual add dialog
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualFullName, setManualFullName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualPassword, setManualPassword] = useState("");
  const [manualRolePreset, setManualRolePreset] = useState("admin");
  const [manualDepartment, setManualDepartment] = useState("");
  const [manualJobTitle, setManualJobTitle] = useState("");
  const [manualClientId, setManualClientId] = useState("");
  const [showManualPassword, setShowManualPassword] = useState(false);
  const [manualLoading, setManualLoading] = useState(false);


  // App link modal (stays on this page, never navigates)
  const [appLinkClient, setAppLinkClient] = useState<ClientOption | null>(null);
  const [appLinkSelectValue, setAppLinkSelectValue] = useState<string>("");

  // Stats dialog
  const [statsFor, setStatsFor] = useState<UserRow | null>(null);

  // Edit email dialog
  const [editEmailFor, setEditEmailFor] = useState<UserRow | null>(null);
  const [editEmailValue, setEditEmailValue] = useState("");
  const [editEmailLoading, setEditEmailLoading] = useState(false);
  // Edit phone dialog
  const [editPhoneFor, setEditPhoneFor] = useState<UserRow | null>(null);
  const [editPhoneValue, setEditPhoneValue] = useState("");
  const [editPhoneLoading, setEditPhoneLoading] = useState(false);


  const manualRoleOptions = [
    { value: "admin", label: "Admin" },
  ];

  const fetchData = async () => {
    const [clientsRes, rolesRes, wsRes, empRes] = await Promise.all([
      // Dec 9 2026 audit: archived test workspaces stay off Team & Access (the demo account is left as it is).
      supabase.from("clients").select("id, business_name, workspace_slug, owner_name, owner_email, owner_phone, sms_consent")
        .or("status.is.null,status.neq.archived").order("business_name"),
      supabase.from("user_roles").select("id, user_id, role, client_id, status"),
      supabase.from("workspace_users").select("user_id, client_id, status, full_name, email, role_preset"),
      supabase.from("employee_profiles").select("user_id, client_id, full_name, email, employee_role, status"),
    ]);

    const clientList = (clientsRes.data ?? []) as ClientOption[];
    const roleRows = (rolesRes.data ?? []) as any[];
    const wsRows = (wsRes.data ?? []) as any[];
    const empRows = (empRes.data ?? []) as any[];

    // Identity lookup
    const identity = new Map<string, { full_name: string; email: string }>();
    [...wsRows, ...empRows].forEach((r) => {
      if (!r?.user_id) return;
      const existing = identity.get(r.user_id);
      identity.set(r.user_id, {
        full_name: existing?.full_name || r.full_name || "",
        email: existing?.email || r.email || "",
      });
    });

    // Build group buckets
    const buckets = new Map<string, WorkspaceGroupData>();
    buckets.set(PLATFORM_KEY, { id: PLATFORM_KEY, name: "Platform-wide (Admin / Service Manager)", users: [] });
    clientList.forEach((c) => buckets.set(c.id, { id: c.id, name: c.business_name || `Workspace ${c.id.slice(0, 8)}`, users: [] }));
    const ensureBucket = (id: string | null): WorkspaceGroupData => {
      const key = id ?? PLATFORM_KEY;
      if (!buckets.has(key)) {
        buckets.set(key, { id: key, name: `Workspace ${key.slice(0, 8)}`, users: [] });
      }
      return buckets.get(key)!;
    };

    const seen = new Set<string>(); // `${clientKey}:${user_id}`
    const pushUser = (row: UserRow) => {
      const sig = `${row.client_id ?? PLATFORM_KEY}:${row.user_id}`;
      if (seen.has(sig)) return;
      seen.add(sig);
      ensureBucket(row.client_id).users.push(row);
    };

    // 1. user_roles -> definitive role/status
    roleRows.forEach((r) => {
      if (!r?.user_id) return;
      const id = identity.get(r.user_id);
      pushUser({
        key: `role-${r.id}`,
        user_id: r.user_id,
        full_name: id?.full_name || "",
        email: id?.email || "",
        role: r.role || "unknown",
        role_id: r.id,
        client_id: r.client_id ?? null,
        status: r.status === "suspended" ? "suspended" : "active",
      });
    });

    // 2. employee_profiles -> ensure marketing_staff / employees appear under their client
    empRows.forEach((e) => {
      if (!e?.user_id || !e?.client_id) return;
      pushUser({
        key: `emp-${e.user_id}-${e.client_id}`,
        user_id: e.user_id,
        full_name: e.full_name || identity.get(e.user_id)?.full_name || "",
        email: e.email || identity.get(e.user_id)?.email || "",
        role: e.employee_role || "marketing_staff",
        role_id: null,
        client_id: e.client_id,
        status: e.status === "suspended" ? "suspended" : "active",
      });
    });

    // 3. workspace_users -> ensure all members appear
    wsRows.forEach((w) => {
      if (!w?.user_id || !w?.client_id) return;
      pushUser({
        key: `ws-${w.user_id}-${w.client_id}`,
        user_id: w.user_id,
        full_name: w.full_name || identity.get(w.user_id)?.full_name || "",
        email: w.email || identity.get(w.user_id)?.email || "",
        role: w.role_preset || "client_team",
        role_id: null,
        client_id: w.client_id,
        status: w.status === "suspended" ? "suspended" : "active",
      });
    });

    // Employee profiles whose user has zero rows in user_roles (needs a manual decision)
    const usersWithRoles = new Set(roleRows.map((r) => r.user_id));
    const missing = new Map<string, { user_id: string; full_name: string; email: string }>();
    empRows.forEach((e) => {
      if (!e?.user_id || usersWithRoles.has(e.user_id)) return;
      if (missing.has(e.user_id)) return;
      missing.set(e.user_id, {
        user_id: e.user_id,
        full_name: e.full_name || identity.get(e.user_id)?.full_name || "",
        email: e.email || identity.get(e.user_id)?.email || "",
      });
    });
    setMissingRoleProfiles(Array.from(missing.values()));

    const result = Array.from(buckets.values()).filter((g) => g.users.length > 0);
    console.log("[AdminTeam] groups:", result.map((g) => ({ name: g.name, count: g.users.length })));
    setClients(clientList);
    setGroups(result);
  };

  useEffect(() => { fetchData(); }, []);

  // --- Edge function invocation diagnostics -------------------------------
  // Returns null when a valid session exists, otherwise a user-facing message.
  const checkSession = async (): Promise<string | null> => {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        console.error("[AdminTeam] getSession error:", error);
        return "Your session expired — please refresh and sign in again";
      }
      const session = data?.session;
      if (!session?.access_token) return "Your session expired — please refresh and sign in again";
      if (session.expires_at && session.expires_at * 1000 <= Date.now()) {
        const refreshed = await supabase.auth.refreshSession();
        if (refreshed.error || !refreshed.data?.session?.access_token) {
          return "Your session expired — please refresh and sign in again";
        }
      }
      return null;
    } catch (e) {
      console.error("[AdminTeam] session check threw:", e);
      return "Your session expired — please refresh and sign in again";
    }
  };

  // Extracts the most specific error text available from a functions.invoke result.
  const describeInvokeError = async (res: any, fallback: string): Promise<string> => {
    console.error("[AdminTeam] edge function failure — full response:", res);
    if (res?.data?.error) return String(res.data.error);

    const err: any = res?.error;
    const ctx: any = err?.context;
    if (ctx) {
      console.error("[AdminTeam] error context:", ctx, "status:", ctx?.status);
      // ctx is often a Response object from the functions client
      if (typeof ctx?.json === "function" || typeof ctx?.text === "function") {
        try {
          const cloned = typeof ctx.clone === "function" ? ctx.clone() : ctx;
          const text = await cloned.text();
          console.error("[AdminTeam] error body:", text);
          try {
            const parsed = JSON.parse(text);
            const msg = parsed?.error || parsed?.message;
            if (msg) return `${msg}${ctx.status ? ` (HTTP ${ctx.status})` : ""}`;
          } catch {
            if (text) return `${text.slice(0, 300)}${ctx.status ? ` (HTTP ${ctx.status})` : ""}`;
          }
        } catch (e) {
          console.error("[AdminTeam] failed reading error body:", e);
        }
      }
      const ctxMsg = ctx?.error || ctx?.message;
      if (ctxMsg) return `${ctxMsg}${ctx?.status ? ` (HTTP ${ctx.status})` : ""}`;
      if (ctx?.status) return `${fallback} (HTTP ${ctx.status})`;
    }

    const name = err?.name;
    if (name === "FunctionsFetchError") {
      return "Could not reach the server — check your connection and try again";
    }
    if (err?.message) return `${fallback}: ${err.message}`;
    return fallback;
  };

  const handleInvite = async () => {
    if (!inviteEmail) { toast.error("Email is required"); return; }
    setLoading(true);
    try {
      const sessionIssue = await checkSession();
      if (sessionIssue) { toast.error(sessionIssue); throw new Error("__handled__"); }
      const res = await supabase.functions.invoke("invite-user", {
        body: {
          email: inviteEmail,
          full_name: inviteName.trim() || undefined,
          role: inviteRole === "service" ? "admin" : inviteRole,
          position: inviteRole === "service" ? "Service" : inviteRole === "marketing_staff" ? "Salesman" : inviteRole === "admin" ? "Admin" : undefined,
          client_id: ["client_owner", "client_team", "read_only", "project_manager"].includes(inviteRole) ? inviteClientId || null : null,
        },
      });
      if (res.error || res.data?.error) {
        toast.error(await describeInvokeError(res, "Failed to invite user"));
      } else {
        toast.success("Invitation sent to " + inviteEmail);
        // Service employees get the Service Calendar template straight away (Dec 10 2026).
        const newId = res.data?.user_id;
        if (inviteRole === "service" && newId && !res.data?.already_existed) {
          const { data: tpl } = await (supabase as any).from("bdr_calendars").select("id").eq("is_template", true).eq("calendar_type", "service").limit(1).maybeSingle();
          if (tpl?.id) {
            const { error: calErr } = await (supabase as any).rpc("nl_assign_calendar_template", { _template_id: tpl.id, _user_id: newId });
            if (calErr) toast.error("Invite sent, but the Service Calendar wasn't attached: " + calErr.message);
          }
        }
        setShowInvite(false);
        setInviteEmail(""); setInviteName("");
        fetchData();
      }
    } catch (err: any) {
      if (err?.message === "__handled__") { /* already surfaced */ }
      else toast.error(err.message || "Failed to invite user");
    }
    setLoading(false);
  };

  const deleteAccount = async (userId: string) => {
    if (!window.confirm("Permanently delete this account? This removes their login, profile, and all role assignments. This cannot be undone.")) return;
    const res = await supabase.functions.invoke("delete-employee-account", { body: { user_id: userId } });
    if (res.error || res.data?.error) {
      toast.error(await describeInvokeError(res, "Failed to delete account"));
      return;
    }
    if (res.data?.warning) toast.warning(res.data.warning);
    else toast.success("Account permanently deleted");
    fetchData();
  };

  const handleRemove = async (row: UserRow) => {
    if (!row.user_id) { toast.error("No user account found for this row"); return; }
    await deleteAccount(row.user_id);
  };

  const openEditEmail = (row: UserRow) => {
    setEditEmailFor(row);
    setEditEmailValue(row.email || "");
  };

  const handleEditEmailSubmit = async () => {
    if (!editEmailFor) return;
    const newEmail = editEmailValue.trim().toLowerCase();
    if (!newEmail) { toast.error("Email is required"); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      toast.error("Invalid email format"); return;
    }
    if (newEmail.length > 255) { toast.error("Email must be under 255 characters"); return; }
    if (newEmail === (editEmailFor.email || "").toLowerCase()) {
      toast.error("New email is the same as the current email"); return;
    }
    setEditEmailLoading(true);
    try {
      const sessionIssue = await checkSession();
      if (sessionIssue) { toast.error(sessionIssue); throw new Error("__handled__"); }
      const res = await supabase.functions.invoke("update-user-email", {
        body: { user_id: editEmailFor.user_id, new_email: newEmail },
      });
      if (res.error || res.data?.error) {
        toast.error(await describeInvokeError(res, "Failed to update email"));
      } else {
        toast.success("Email updated");
        setEditEmailFor(null);
        setEditEmailValue("");
        fetchData();
      }
    } catch (err: any) {
      if (err?.message === "__handled__") { /* already surfaced */ }
      else toast.error(err.message || "Failed to update email");
    }
    setEditEmailLoading(false);
  };

  const openEditPhone = async (row: UserRow) => {
    setEditPhoneFor(row);
    setEditPhoneValue("");
    try {
      const { data } = await (supabase.auth as any).admin.getUserById(row.user_id);
      const existing = data?.user?.user_metadata?.phone;
      if (typeof existing === "string") setEditPhoneValue(existing);
    } catch {
      // best-effort prefill
    }
  };

  const handleEditPhoneSubmit = async () => {
    if (!editPhoneFor) return;
    const newPhone = editPhoneValue.trim();
    if (newPhone && !/^\+[1-9]\d{7,14}$/.test(newPhone)) {
      toast.error("Phone must be E.164 format (e.g. +15551234567)");
      return;
    }
    setEditPhoneLoading(true);
    try {
      const sessionIssue = await checkSession();
      if (sessionIssue) { toast.error(sessionIssue); throw new Error("__handled__"); }
      const res = await supabase.functions.invoke("update-user-phone", {
        body: { user_id: editPhoneFor.user_id, new_phone: newPhone },
      });
      if (res.error || res.data?.error) {
        toast.error(await describeInvokeError(res, "Failed to update phone"));
      } else {
        toast.success("Phone updated");
        setEditPhoneFor(null);
        setEditPhoneValue("");
      }
    } catch (err: any) {
      if (err?.message === "__handled__") { /* already surfaced */ }
      else toast.error(err.message || "Failed to update phone");
    }
    setEditPhoneLoading(false);
  };



  const resetManualForm = () => {
    setManualFullName(""); setManualEmail(""); setManualPhone(""); setManualPassword("");
    setManualRolePreset("admin"); setManualDepartment(""); setManualJobTitle("");
    setManualClientId(""); setShowManualPassword(false);
  };

  const handleManualCreate = async () => {
    if (!manualFullName.trim() || !manualEmail.trim() || !manualPassword) {
      toast.error("Full name, email, and temporary password are required"); return;
    }
    { const bad = await passwordProblemFull(manualPassword); if (bad) { toast.error(bad); return; } }
    const phoneTrimmed = manualPhone.trim();
    const phoneRequired = ["bdr", "sdr"].includes(manualRolePreset);
    if (phoneRequired && !phoneTrimmed) {
      toast.error("Phone number is required for salesmen"); return;
    }
    if (phoneTrimmed && !/^\+[1-9]\d{7,14}$/.test(phoneTrimmed)) {
      toast.error("Phone must be in E.164 format (e.g. +18055551234)"); return;
    }
    setManualLoading(true);
    try {
      const sessionIssue = await checkSession();
      if (sessionIssue) { toast.error(sessionIssue); throw new Error("__handled__"); }
      const res = await supabase.functions.invoke("create-user-manual", {
        body: {
          full_name: manualFullName.trim(),
          email: manualEmail.trim(),
          phone: phoneTrimmed || null,
          temporary_password: manualPassword,
          role_preset: manualRolePreset,
          department: manualDepartment.trim() || null,
          job_title: manualJobTitle.trim() || null,
          client_id: manualClientId || null,
        },
      });
      if (res.error || res.data?.error) {
        toast.error(await describeInvokeError(res, "Failed to create account"));
      } else {
        toast.success("Account created successfully");
        setShowManualAdd(false);
        resetManualForm();
        fetchData();
      }
    } catch (err: any) {
      if (err?.message === "__handled__") { /* already surfaced */ }
      else toast.error(err.message || "Failed to create account");
    }
    setManualLoading(false);
  };


  const ROLE_LABELS: Record<string, string> = {
    marketing_staff: "Salesmen",
    service_poc: "Service POC",
  };
  const roleLabel = (r: string) => ROLE_LABELS[r] || r.replace(/_/g, " ");

  const roleColor = (r: string) => {
    if (r === "service_poc") return "bg-teal-500/15 text-teal-300";
    if (r === "admin") return "bg-[hsla(211,96%,60%,.15)] text-[hsl(var(--nl-electric))]";
    if (r === "operator" || r === "service_manager") return "bg-[hsla(197,92%,68%,.15)] text-[hsl(var(--nl-sky))]";
    if (r === "project_manager") return "bg-purple-500/15 text-purple-300";
    if (r === "bdr" || r === "sdr") return "bg-amber-500/15 text-amber-300";
    return "bg-white/5 text-white/60";
  };

  const openAppLinkFor = (id: string) => {
    if (!id) return;
    const c = clients.find((x) => x.id === id) ?? null;
    setAppLinkClient(c);
  };

  return (
    <div className="space-y-6">
      <div className="w-full">

      {missingRoleProfiles.length > 0 && (
        <Card className="p-4 bg-amber-500/[0.07] border border-amber-500/30">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 text-amber-300 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-amber-200">
                {missingRoleProfiles.length} account{missingRoleProfiles.length === 1 ? "" : "s"} missing a role assignment
              </h3>
              <p className="text-xs text-white/60 mt-1">
                These employee profiles have no row in user_roles, so they have no permissions. Assign a role manually — the correct
                role is a decision, not a default.
              </p>
              <ul className="mt-3 space-y-1.5">
                {missingRoleProfiles.map((m) => (
                  <li key={m.user_id} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-white/90">{m.full_name || "(no name)"}</span>
                    <span className="text-white/50 break-all">{m.email || "(no email)"}</span>
                    <span className="text-white/30 font-mono">{m.user_id.slice(0, 8)}</span>
                    <Badge className="bg-amber-500/15 text-amber-300 border-0">no role</Badge>
                    <button
                      onClick={() => deleteAccount(m.user_id)}
                      className="text-white/30 hover:text-red-400 transition-colors"
                      title="Delete account"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      )}

      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Team & Users</h1>
          <p className="text-sm text-white/50 mt-1">Invite and manage platform users</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Dialog open={showInvite} onOpenChange={setShowInvite}>
            <DialogTrigger asChild>
              <Button className="bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white">
                <UserPlus className="h-4 w-4 mr-1" /> Invite User
              </Button>
            </DialogTrigger>
            <DialogContent style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}>
              <DialogHeader><DialogTitle className="text-white">Invite User</DialogTitle></DialogHeader>
              <div className="space-y-3 mt-2">
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Full name (shown in their invite email)</label>
                  <Input value={inviteName} onChange={e => setInviteName(e.target.value)} placeholder="Jane Smith"
                    className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30" />
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Email</label>
                  <Input value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="user@example.com"
                    className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30" />
                </div>
                <p className="text-xs text-white/60">Adding a salesman? Use <a href="/admin/salesmen" className="text-sky-300 hover:underline">Salesmen → Add salesman</a> — it sends their login and paperwork together.</p>
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Role</label>
                  <select value={inviteRole} onChange={e => setInviteRole(e.target.value)}
                    className="w-full h-10 rounded-md bg-white/[0.06] border border-white/10 text-white text-sm px-3">
                    <option value="admin">Admin</option>
                    <option value="service">Service employee (admin access + service calendar)</option>
                    <option value="client_owner">Client Owner</option>
                  </select>
                </div>
                {["client_owner", "client_team", "read_only", "project_manager"].includes(inviteRole) && (
                  <div>
                    <label className="text-xs text-white/50 mb-1 block">Assign to Client</label>
                    <select value={inviteClientId} onChange={e => setInviteClientId(e.target.value)}
                      className="w-full h-10 rounded-md bg-white/[0.06] border border-white/10 text-white text-sm px-3">
                      <option value="">Select client...</option>
                      {clients.map(c => <option key={c.id} value={c.id}>{c.business_name}</option>)}
                    </select>
                  </div>
                )}
                <Button onClick={handleInvite} disabled={loading} className="w-full bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white">
                  {loading ? "Sending..." : "Send Invitation"}
                </Button>
                <p className="text-[10px] text-white/30 text-center">User will receive an email to set their password</p>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={showManualAdd} onOpenChange={(o) => { setShowManualAdd(o); if (!o) resetManualForm(); }}>
            <DialogTrigger asChild>
              <Button className="bg-white/[0.06] hover:bg-white/[0.1] text-white border border-white/10">
                <UserRoundPlus className="h-4 w-4 mr-1" /> Add Manually
              </Button>
            </DialogTrigger>
            <DialogContent style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}>
              <DialogHeader><DialogTitle className="text-white">Add Manually</DialogTitle></DialogHeader>
              <div className="space-y-3 mt-2">
                <div><label className="text-xs text-white/50 mb-1 block">Full Name</label><Input value={manualFullName} onChange={e => setManualFullName(e.target.value)} className="bg-white/[0.06] border-white/10 text-white" /></div>
                <div><label className="text-xs text-white/50 mb-1 block">Email</label><Input type="email" value={manualEmail} onChange={e => setManualEmail(e.target.value)} className="bg-white/[0.06] border-white/10 text-white" /></div>
                <div>
                  <label className="text-xs text-white/50 mb-1 block">
                    Phone {["bdr", "sdr"].includes(manualRolePreset) ? <span className="text-[hsl(var(--nl-electric))]">*</span> : <span className="text-white/30">(optional)</span>}
                  </label>
                  <Input
                    type="tel"
                    value={manualPhone}
                    onChange={e => setManualPhone(e.target.value)}
                    placeholder="+18055551234"
                    className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30"
                  />
                  <p className="text-[10px] text-white/30 mt-1">E.164 format. Used for salesman booking confirmation texts.</p>
                </div>
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Temporary Password</label>
                  <div className="relative">
                    <Input type={showManualPassword ? "text" : "password"} value={manualPassword} onChange={e => setManualPassword(e.target.value)} className="bg-white/[0.06] border-white/10 text-white pr-10" />
                    <button type="button" onClick={() => setShowManualPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70">
                      {showManualPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <PasswordRules value={manualPassword} />
                </div>
                <p className="text-xs text-white/60">Adding a salesman? Use <a href="/admin/salesmen" className="text-sky-300 hover:underline">Salesmen → Add salesman</a> — it sends their login and paperwork together.</p>
                <div>
                  <label className="text-xs text-white/50 mb-1 block">Role preset</label>
                  <select value={manualRolePreset} onChange={e => { const v = e.target.value; setManualRolePreset(v); if (v === "admin") setManualClientId(""); }} className="w-full h-10 rounded-md bg-white/[0.06] border border-white/10 text-white text-sm px-3">
                    {manualRoleOptions.map(role => <option key={role.value} value={role.value}>{role.label}</option>)}
                  </select>
                </div>
                {["marketing_staff", "service_poc"].includes(manualRolePreset) ? (
                  <div>
                    <label className="text-xs text-white/50 mb-1 block">Assign to Client</label>
                    <select value={manualClientId} onChange={e => setManualClientId(e.target.value)} className="w-full h-10 rounded-md bg-white/[0.06] border border-white/10 text-white text-sm px-3">
                      <option value="">NewLight Internal (default)</option>
                      {clients.map(c => <option key={c.id} value={c.id}>{c.business_name}</option>)}
                    </select>
                  </div>
                ) : (
                  <div><label className="text-xs text-white/50 mb-1 block">Assignment</label><div className="w-full h-10 rounded-md bg-white/[0.03] border border-white/10 text-white/60 text-sm px-3 flex items-center">Platform-wide (Internal Team)</div></div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="text-xs text-white/50 mb-1 block">Department</label><Input value={manualDepartment} onChange={e => setManualDepartment(e.target.value)} className="bg-white/[0.06] border-white/10 text-white" /></div>
                  <div><label className="text-xs text-white/50 mb-1 block">Job Title</label><Input value={manualJobTitle} onChange={e => setManualJobTitle(e.target.value)} className="bg-white/[0.06] border-white/10 text-white" /></div>
                </div>
                <Button onClick={handleManualCreate} disabled={manualLoading} className="w-full bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white">{manualLoading ? "Creating..." : "Create Account"}</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Client app download links - dropdown opens modal on this same page */}
      <Card className="border-0 bg-white/[0.04] p-4" style={{ borderColor: "hsla(211,96%,60%,.08)" }}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <div>
            <p className="text-sm font-semibold text-white">Client app download links</p>
            <p className="text-xs text-white/40 mt-1">Preview, copy, or resend any client's branded app download link.</p>
          </div>
          <select
            value={appLinkSelectValue}
            onChange={(e) => {
              const id = e.target.value;
              setAppLinkSelectValue(id);
              openAppLinkFor(id);
            }}
            className="h-10 rounded-md bg-white/[0.06] border border-white/10 text-white text-sm px-3 min-w-[220px]"
          >
            <option value="">Select client…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}
          </select>
        </div>
      </Card>

      {/* Grouped workspace sections */}
      {groups.length === 0 ? (
        <Card className="border-0 bg-white/[0.04] p-12 text-center text-white/30" style={{ borderColor: "hsla(211,96%,60%,.08)" }}>
          No users found
        </Card>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <WorkspaceGroupCard
              key={g.id}
              group={g}
              defaultOpen={g.id === PLATFORM_KEY}
              roleColor={roleColor}
              roleLabel={roleLabel}
              onStats={setStatsFor}
              onRemove={handleRemove}
              onEditEmail={openEditEmail}
              onEditPhone={openEditPhone}


            />
          ))}
        </div>
      )}

      {/* Send App Link modal - lives on this page; closing resets the dropdown */}


      {/* Send App Link modal - lives on this page; closing resets the dropdown */}
      <SendAppLinkDialog
        client={appLinkClient}
        open={!!appLinkClient}
        onOpenChange={(open) => {
          if (!open) {
            setAppLinkClient(null);
            setAppLinkSelectValue("");
          }
        }}
        onSent={fetchData}
      />

      {/* Employee stats / Login As dialog */}
      {statsFor && (
        <EmployeeStatsDialog
          open={!!statsFor}
          onOpenChange={(o) => { if (!o) setStatsFor(null); }}
          userId={statsFor.user_id}
          role={statsFor.role}
          clientId={statsFor.client_id}
          clientName={(statsFor as any)._groupName ?? (statsFor.client_id ? clients.find(c => c.id === statsFor.client_id)?.business_name ?? null : null)}
          status={statsFor.status}
          onMutated={fetchData}
          returnPath="/admin/team"
        />
      )}

      <Dialog open={!!editEmailFor} onOpenChange={(o) => { if (!o) { setEditEmailFor(null); setEditEmailValue(""); } }}>
        <DialogContent style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}>
          <DialogHeader><DialogTitle className="text-white">Edit Email</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-2">
            {editEmailFor && (
              <div className="text-xs text-white/50">
                Updating email for <span className="text-white/80">{editEmailFor.full_name || editEmailFor.user_id.slice(0, 8) + "…"}</span>
              </div>
            )}
            <div>
              <label className="text-xs text-white/50 mb-1 block">Current Email</label>
              <div className="w-full h-10 rounded-md bg-white/[0.03] border border-white/10 text-white/60 text-sm px-3 flex items-center">
                {editEmailFor?.email || "—"}
              </div>
            </div>
            <div>
              <label className="text-xs text-white/50 mb-1 block">New Email</label>
              <Input
                type="email"
                value={editEmailValue}
                onChange={e => setEditEmailValue(e.target.value)}
                placeholder="new@example.com"
                className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30"
              />
            </div>
            <Button onClick={handleEditEmailSubmit} disabled={editEmailLoading} className="w-full bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white">
              {editEmailLoading ? "Updating..." : "Update Email"}
            </Button>
            <p className="text-[10px] text-white/30 text-center">Bypasses email confirmation (internal admin action).</p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editPhoneFor} onOpenChange={(o) => { if (!o) { setEditPhoneFor(null); setEditPhoneValue(""); } }}>
        <DialogContent style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}>
          <DialogHeader><DialogTitle className="text-white">Edit Phone</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-2">
            {editPhoneFor && (
              <div className="text-xs text-white/50">
                Updating phone for <span className="text-white/80">{editPhoneFor.full_name || editPhoneFor.user_id.slice(0, 8) + "…"}</span>
              </div>
            )}
            <div>
              <label className="text-xs text-white/50 mb-1 block">Phone</label>
              <Input
                type="tel"
                value={editPhoneValue}
                onChange={e => setEditPhoneValue(e.target.value)}
                placeholder="+18055551234"
                className="bg-white/[0.06] border-white/10 text-white placeholder:text-white/30"
              />
            </div>
            <Button onClick={handleEditPhoneSubmit} disabled={editPhoneLoading} className="w-full bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white">
              {editPhoneLoading ? "Updating..." : "Update Phone"}
            </Button>
            <p className="text-[10px] text-white/30 text-center">Stored on auth user_metadata.phone.</p>
          </div>
        </DialogContent>
      </Dialog>



      </div>
    </div>
  );
}

function WorkspaceGroupCard({
  group, defaultOpen, roleColor, roleLabel, onStats, onRemove, onEditEmail, onEditPhone,
}: {
  group: WorkspaceGroupData;
  defaultOpen?: boolean;
  roleColor: (r: string) => string;
  roleLabel: (r: string) => string;
  onStats: (r: UserRow) => void;
  onRemove: (r: UserRow) => void;
  onEditEmail: (r: UserRow) => void;
  onEditPhone: (r: UserRow) => void;
}) {

  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <Card className="border-0 bg-white/[0.04] backdrop-blur-sm overflow-hidden" style={{ borderColor: "hsla(211,96%,60%,.08)" }}>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/[0.03] transition-colors">
          <div className="flex items-center gap-3">
            <Users className="h-4 w-4 text-white/40" />
            <span className="text-sm font-semibold text-white">{group.name}</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-white/60">
              {group.users.length} {group.users.length === 1 ? "member" : "members"}
            </span>
          </div>
          <ChevronDown className={`h-4 w-4 text-white/40 transition-transform ${open ? "rotate-180" : ""}`} />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="overflow-x-auto border-t border-white/[0.06]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  {["Name", "Email", "Role", "Status", "Actions"].map((h) => (
                    <th key={h} className="text-left px-4 py-2 text-[10px] text-white/40 uppercase tracking-wider font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {group.users.map((u, i) => (
                  <motion.tr key={u.key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.02 }}
                    className="border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors">
                    <td className="px-4 py-3 text-white/90 text-sm">
                      {u.full_name || <span className="text-white/40 font-mono text-xs">{u.user_id.slice(0, 8)}…</span>}
                    </td>
                    <td className="px-4 py-3 text-white/60 text-xs">{u.email || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full capitalize ${roleColor(u.role)}`}>
                        {roleLabel(u.role)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.status === "suspended" ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 uppercase tracking-wider">Suspended</span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 uppercase tracking-wider">Active</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {u.role === "marketing_staff" && <RepPaperwork userId={u.user_id} name={u.full_name || ""} />}
                        {u.role === "marketing_staff" && <RepOnboarding userId={u.user_id} name={u.full_name || ""} />}
                        <button
                          onClick={() => onStats({ ...u, client_id: u.client_id ?? (group.id === "__platform__" ? null : group.id), _groupName: group.name } as any)}
                          className="text-white/40 hover:text-[hsl(var(--nl-electric))] transition-colors"
                          title="View stats, controls & Login As"
                        >
                          <Activity className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onEditEmail(u)}
                          className="text-white/30 hover:text-[hsl(var(--nl-electric))] transition-colors"
                          title="Edit email"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onEditPhone(u)}
                          className="text-white/30 hover:text-[hsl(var(--nl-electric))] transition-colors"
                          title="Edit phone"
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onRemove(u)}
                          className="text-white/30 hover:text-red-400 transition-colors"
                          title="Delete account"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
