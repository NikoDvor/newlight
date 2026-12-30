import { PasswordRules } from "@/components/auth/PasswordRules";
import { PASSWORD_HINT, passwordProblemFull } from "@/lib/passwordRules";
import { fetchRows } from "@/lib/salesBoard";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Loader2, KeyRound, Ban, RotateCw, LogIn } from "lucide-react";
import { startImpersonation } from "@/lib/impersonation";
import { getTrainingStatsForUser } from "@/lib/trainingStatsService";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  role: string;
  clientId: string | null;
  clientName?: string | null;
  status: "active" | "suspended";
  onMutated?: () => void;
  returnPath?: string;
}

interface UserDetails {
  email?: string;
  phone?: string;
  created_at?: string;
  last_sign_in_at?: string;
  banned_until?: string;
}

const STAGES = ["Cold", "Warm", "Hot", "Won"] as const;

export function EmployeeStatsDialog(props: Props) {
  const { open, onOpenChange, userId, role, clientId, clientName, status, onMutated, returnPath } = props;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  // Set password (Dec 10 2026): admin types a password for this person; they can change it later in My Profile.
  const [pwOpen, setPwOpen] = useState(false);
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [details, setDetails] = useState<UserDetails>({});
  const [profile, setProfile] = useState<{ full_name?: string } | null>(null);
  const [workspaceLabel, setWorkspaceLabel] = useState<string | null>(null);

  const [sessionCount, setSessionCount] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [lastSession, setLastSession] = useState<{ login_at: string; device_type: string | null } | null>(null);

  const [pipelineCounts, setPipelineCounts] = useState<Record<string, number>>({});
  const [dialCount, setDialCount] = useState(0);
  const [apptCount, setApptCount] = useState(0);
  const [bookingRate, setBookingRate] = useState(0);

  const [certStatus, setCertStatus] = useState<string>("not_started");
  const [moduleProgress, setModuleProgress] = useState<Array<{ module: string; pct: number }>>([]);
  const [quizAttempts, setQuizAttempts] = useState<Array<{ module: string; level: string; count: number }>>([]);
  const [objectionProgress, setObjectionProgress] = useState<Array<{ category: string; count: number }>>([]);

  const [activity, setActivity] = useState<Array<{ id: string; action: string; target: string | null; created_at: string }>>([]);

  useEffect(() => {
    if (!open) return;
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);

  async function loadAll() {
    setLoading(true);
    try {
      // Employee profile name
      const { data: prof } = await supabase
        .from("employee_profiles")
        .select("full_name")
        .eq("user_id", userId)
        .maybeSingle();
      setProfile(prof ?? null);

      // Resolve actual workspace from workspace_users -> clients (fallback to employee_profiles.client_id)
      try {
        const { data: wsRows } = await (supabase as any)
          .from("workspace_users")
          .select("client_id, status")
          .eq("user_id", userId);
        const activeWs = (wsRows ?? []).find((w: any) => w.status === "active") ?? (wsRows ?? [])[0];
        let resolvedClientId: string | null = activeWs?.client_id ?? null;
        if (!resolvedClientId) {
          const { data: emp } = await (supabase as any)
            .from("employee_profiles")
            .select("client_id")
            .eq("user_id", userId)
            .maybeSingle();
          resolvedClientId = emp?.client_id ?? null;
        }
        if (resolvedClientId) {
          const { data: client } = await (supabase as any)
            .from("clients")
            .select("business_name")
            .eq("id", resolvedClientId)
            .maybeSingle();
          setWorkspaceLabel(client?.business_name ?? null);
        } else {
          setWorkspaceLabel(null);
        }
      } catch { setWorkspaceLabel(null); }

      // Auth details via edge function
      try {
        const { data: d } = await supabase.functions.invoke("admin-user-actions", {
          body: { action: "get_user_details", target_user_id: userId },
        });
        if (d && !d.error) setDetails(d);
      } catch { /* ignore */ }

      // Sessions
      // Every session, paged past the 1,000-row read cap (it used to stop at 500).
      const sArr: any[] = await fetchRows(() => (supabase as any)
        .from("user_sessions")
        .select("login_at, duration_seconds, device_type")
        .eq("user_id", userId)
        .order("login_at", { ascending: false }), 100000).catch(() => []);
      setSessionCount(sArr.length);
      setTotalSeconds(sArr.reduce((acc, s: any) => acc + (s.duration_seconds || 0), 0));
      setLastSession(sArr[0] ? { login_at: sArr[0].login_at, device_type: (sArr[0] as any).device_type } : null);

      // Pipeline counts from nl_bdr_leads.pipeline_stage / status
      try {
        // Paged: a salesman can own more than 1,000 leads (it showed "1000" for 1,209).
        const leads = await fetchRows(() => (supabase as any)
          .from("nl_bdr_leads")
          .select("id, status, pipeline_stage")
          .eq("user_id", userId)
          .order("id"), 100000);
        const counts: Record<string, number> = { Cold: 0, Warm: 0, Hot: 0, Won: 0 };
        (leads ?? []).forEach((l: any) => {
          const key = String(l.pipeline_stage || l.status || "").toLowerCase();
          if (key.includes("won") || key.includes("converted") || key.includes("closed")) counts.Won++;
          else if (key.includes("hot")) counts.Hot++;
          else if (key.includes("warm")) counts.Warm++;
          else counts.Cold++;
        });
        setPipelineCounts(counts);
      } catch {
        setPipelineCounts({ Cold: 0, Warm: 0, Hot: 0, Won: 0 });
      }

      // Dials = calls placed (dial log), same as Salesmen Performance.
      let dials = 0;
      try {
        const { count } = await (supabase as any)
          .from("nl_bdr_dial_log")
          .select("id", { count: "exact", head: true })
          .eq("bdr_user_id", userId);
        dials = count ?? 0;
      } catch { /* ignore */ }
      setDialCount(dials);

      // Appointments from bdr_calendar_events
      let appts = 0;
      try {
        const { count } = await (supabase as any)
          .from("bdr_calendar_events")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .or("source.is.null,source.not.in.(dialer,manual)");
        appts = count ?? 0;
      } catch { /* ignore */ }
      setApptCount(appts);
      setBookingRate(dials > 0 ? Math.round((appts / dials) * 100) : 0);

      // Training stats — pulled from the SAME shared service the BDR Training
      // Track page (employee portal) reads from. No more parallel queries.
      try {
        const stats = await getTrainingStatsForUser(userId);
        setCertStatus(stats.certStatus);
        setModuleProgress(stats.moduleProgress);
        setQuizAttempts(stats.quizAttempts);
      } catch (e) {
        console.error("[EmployeeStats] training stats error:", e);
        setCertStatus("not_started");
        setModuleProgress(Array.from({ length: 10 }, (_, i) => ({ module: `M${i + 1}`, pct: 0 })));
        setQuizAttempts(
          Array.from({ length: 10 }).flatMap((_, i) =>
            ["L1", "L2", "L3"].map((lv) => ({ module: `M${i + 1}`, level: lv, count: 0 }))
          )
        );
      }

      // Objection progress (counts toward 50)
      try {
        const { data: objs } = await supabase
          .from("nl_bdr_objections" as any)
          .select("objection_category")
          .eq("user_id", userId);
        const map = new Map<string, number>();
        (objs ?? []).forEach((o: any) => map.set(o.objection_category, (map.get(o.objection_category) || 0) + 1));
        setObjectionProgress(Array.from(map.entries()).map(([category, count]) => ({ category, count })));
      } catch { setObjectionProgress([]); }

      // Activity log
      const { data: acts } = await supabase
        .from("user_activity_log")
        .select("id, action, target, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(200);
      setActivity(acts ?? []);
    } finally {
      setLoading(false);
    }
  }

  async function invokeAction(action: string, payload?: Record<string, unknown>) {
    setBusy(action);
    try {
      const { data, error } = await supabase.functions.invoke("admin-user-actions", {
        body: { action, target_user_id: userId, target_email: details.email, ...payload },
      });
      if (error || data?.error) {
        toast.error(data?.error || error?.message || "Action failed");
      } else {
        toast.success("Done");
        onMutated?.();
        void loadAll();
      }
    } catch (e: any) {
      toast.error(e.message ?? "Action failed");
    } finally {
      setBusy(null);
    }
  }

  const fullName = profile?.full_name || details.email || "Unknown user";
  const hours = (totalSeconds / 3600).toFixed(1);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl max-h-[90vh] overflow-y-auto"
        style={{ background: "hsl(218 35% 12%)", border: "1px solid hsla(211,96%,60%,.15)", color: "white" }}
      >
        <DialogHeader>
          <DialogTitle className="text-white flex items-center gap-2">
            {fullName}
            {status === "suspended" && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 uppercase tracking-wider">
                Suspended
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-16 flex items-center justify-center text-white/40">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading…
          </div>
        ) : (
          <div className="space-y-5 text-sm">
            {/* Identity */}
            <Section title="Account">
              <Row label="Email" value={details.email} />
              <Row label="Phone" value={details.phone} />
              <Row label="Role" value={role.replace(/_/g, " ")} />
              <Row label="Workspace" value={workspaceLabel ?? (clientName && !clientName.startsWith("Platform-wide") ? clientName : null) ?? (clientId ? clientId.slice(0, 8) : "Platform-wide")} />
              <Row label="Status" value={status} />
              <Row label="Created" value={fmtDate(details.created_at)} />
              <Row label="Last login" value={fmtDate(details.last_sign_in_at ?? lastSession?.login_at)} />
              <Row label="Last device" value={lastSession?.device_type ?? "—"} />
              <Row label="Total sessions" value={String(sessionCount)} />
              <Row label="Hours on app" value={`${hours}h`} />
            </Section>

            {/* Pipeline / sales */}
            <Section title="Pipeline">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {STAGES.map((s) => (
                  <Stat key={s} label={s} value={pipelineCounts[s] ?? 0} />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <Stat label="Dials" value={dialCount} />
                <Stat label="Appts booked" value={apptCount} />
                <Stat label="Booking rate" value={`${bookingRate}%`} />
              </div>
            </Section>

            {/* Training */}
            <Section title="Training & Certification">
              <Row label="Salesman certification" value={certStatus.replace(/_/g, " ")} />
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-2">
                {moduleProgress.map((m) => (
                  <Stat key={m.module} label={m.module} value={`${m.pct}%`} />
                ))}
              </div>
              <div className="mt-3 text-[11px] text-white/40 uppercase tracking-wider">Quiz attempts</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1 mt-1">
                {quizAttempts.map((q) => (
                  <div key={`${q.module}-${q.level}`} className="rounded bg-white/[0.03] px-2 py-1 text-[11px]">
                    <span className="text-white/40">{q.module} {q.level}</span>
                    <span className="ml-1 text-white/80">{q.count}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 text-[11px] text-white/40 uppercase tracking-wider">Objections (of 50)</div>
              <div className="grid grid-cols-3 gap-2 mt-1">
                {objectionProgress.length === 0 ? (
                  <div className="text-white/30 text-xs col-span-3">No objections logged yet</div>
                ) : (
                  objectionProgress.map((o) => (
                    <Stat key={o.category} label={o.category} value={`${o.count}/50`} />
                  ))
                )}
              </div>
            </Section>

            {/* Activity */}
            <Section title="Activity log">
              {activity.length === 0 ? (
                <div className="text-white/30 text-xs">No activity recorded yet.</div>
              ) : (
                <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.04]">
                  {activity.map((a) => (
                    <div key={a.id} className="py-2 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <div className="text-white/80">{a.action}</div>
                        {a.target && <div className="text-white/40">{a.target}</div>}
                      </div>
                      <div className="text-white/30 whitespace-nowrap">{fmtDate(a.created_at)}</div>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            {pwOpen && (
              <form className="rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-2" onSubmit={async (e) => {
                e.preventDefault();
                { const bad = await passwordProblemFull(pw1); if (bad) return toast.error(bad); }
                if (pw1 !== pw2) return toast.error("The two passwords don't match");
                await invokeAction("set_password", { password: pw1 });
                setPw1(""); setPw2(""); setPwOpen(false);
              }}>
                <p className="text-xs text-white/70">Set a password for {profile?.full_name || details.email}. Give it to them yourself; they can change it any time under My Profile → Account.</p>
                <div className="flex flex-wrap gap-2">
                  <input type="password" autoComplete="new-password" value={pw1} onChange={(e) => setPw1(e.target.value)} placeholder="New password"
                    className="flex-1 min-w-[180px] bg-white/5 border border-white/10 rounded-md px-2 py-1.5 text-xs text-white" />
                  <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Confirm password"
                    className="flex-1 min-w-[180px] bg-white/5 border border-white/10 rounded-md px-2 py-1.5 text-xs text-white" />
                  <Button size="sm" type="submit" disabled={!!busy}>Save password</Button>
                  {pw1 && <PasswordRules value={pw1} className="w-full" />}
                </div>
              </form>
            )}
            {/* Account controls */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
              <Button
                size="sm"
                variant="outline"
                disabled={!!busy}
                onClick={() => invokeAction("force_password_reset", { redirect_to: `${/lovable\.app$/.test(window.location.hostname) ? window.location.origin : "https://newlight-app.com"}/reset-password` })}
              >
                <KeyRound className="h-3.5 w-3.5 mr-1" /> Email a reset link
              </Button>
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setPwOpen((v) => !v)}>
                <KeyRound className="h-3.5 w-3.5 mr-1" /> Set password
              </Button>
              {status === "active" ? (
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => invokeAction("suspend")}>
                  <Ban className="h-3.5 w-3.5 mr-1" /> Suspend
                </Button>
              ) : (
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => invokeAction("reactivate")}>
                  <RotateCw className="h-3.5 w-3.5 mr-1" /> Reactivate
                </Button>
              )}
              <Button
                size="sm"
                className="bg-[hsl(var(--nl-electric))] hover:bg-[hsl(var(--nl-deep))] text-white"
                disabled={!!busy}
                onClick={async () => {
                  try {
                    await startImpersonation({
                      targetUserId: userId,
                      targetName: profile?.full_name ?? "",
                      targetEmail: details.email ?? "",
                      returnPath: returnPath ?? window.location.pathname,
                    });
                  } catch (e: any) {
                    toast.error(e?.message || "Failed to impersonate user");
                  }
                }}
              >
                <LogIn className="h-3.5 w-3.5 mr-1" /> Login as this user
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-white/40 mb-2 font-semibold">{title}</div>
      <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-3">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-3 py-1 text-xs">
      <span className="text-white/40">{label}</span>
      <span className="text-white/80 truncate">{value || "—"}</span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded bg-white/[0.04] px-2 py-1.5 text-center">
      <div className="text-[10px] uppercase tracking-wider text-white/40">{label}</div>
      <div className="text-sm font-semibold text-white">{value}</div>
    </div>
  );
}

function fmtDate(s?: string | null) {
  if (!s) return "—";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}
