import { CalendarClock, Clock3, DollarSign, Target, TrendingUp } from "lucide-react";
import { CommissionAllowedButton } from "@/components/sales/CommissionAllowedButton";
import { Card } from "@/components/ui/card";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { GenericPipelineDashboard } from "@/components/employee/GenericPipelineDashboard";
import { ZoomSetupStep } from "@/components/employee/ZoomConnect";

const today = new Date();
const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(today);

function firstName(name?: string | null, email?: string | null) {
  return (name || email || "there").split(/[\s@]/)[0] || "there";
}

function timeGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function StatCard({ label, value, icon: Icon }: { label: string; value: string | number; icon: typeof CalendarClock }) {
  return (
    <Card className="border-border/60 bg-card/70 backdrop-blur-xl p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-bold text-foreground">{value}</p>
        </div>
        <div className="h-10 w-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="border-border/60 bg-card/70 backdrop-blur-xl p-5">
      <h2 className="text-sm font-semibold text-foreground mb-4">{title}</h2>
      {children}
    </Card>
  );
}

function EmptyLine({ label }: { label: string }) {
  return <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-4 text-sm text-muted-foreground">{label}</div>;
}

function Header({ title }: { title: string }) {
  return (
    <div className="flex items-end justify-between gap-4 flex-wrap">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">{dateLabel}</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-foreground">{title}</h1>
      </div>
    </div>
  );
}

export function GenericEmployeeDashboard() {
  const { user, employeeProfile } = useWorkspace();
  const name = employeeProfile?.full_name || user?.user_metadata?.full_name || user?.email;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Header title={`${timeGreeting()}, ${firstName(name, user?.email)}`} />
        <CommissionAllowedButton />
      </div>
      <ZoomSetupStep />
      <GenericPipelineDashboard />
    </div>
  );
}

/* Dec 10 2026: designed layouts, no data connected yet. Rows are blank skeletons, never fake numbers. */
function PreviewNote({ text }: { text: string }) {
  return <div className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground/85">{text}</div>;
}
function GhostTable({ cols, rows = 4 }: { cols: string[]; rows?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border/60">
      <div className="grid gap-2 bg-muted/30 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0,1fr))` }}>
        {cols.map((c) => <span key={c}>{c}</span>)}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid gap-2 border-t border-border/40 px-3 py-3" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0,1fr))` }}>
          {cols.map((c, j) => <span key={c} className="h-2.5 rounded-full bg-muted/50" style={{ width: `${55 + ((i * 7 + j * 13) % 40)}%` }} />)}
        </div>
      ))}
    </div>
  );
}

export function AccountManagerDashboard() {
  return (
    <div className="space-y-6">
      <Header title="Account Manager Dashboard" />
      <PreviewNote text="Preview: this is how your workspace will look. It fills in once clients are assigned to you." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="My clients" value="—" icon={Target} />
        <StatCard label="Renewals in 30 days" value="—" icon={CalendarClock} />
        <StatCard label="At-risk clients" value="—" icon={TrendingUp} />
        <StatCard label="Monthly revenue managed" value="—" icon={DollarSign} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="My clients"><GhostTable cols={["Client", "Package", "Health", "Next check-in"]} /></SectionCard>
        <SectionCard title="Renewals & upsells"><GhostTable cols={["Client", "Renews", "Opportunity"]} /></SectionCard>
        <SectionCard title="At-risk clients"><GhostTable cols={["Client", "Signal", "Since"]} rows={3} /></SectionCard>
        <SectionCard title="Today's tasks"><GhostTable cols={["Task", "Client", "Due"]} rows={3} /></SectionCard>
      </div>
    </div>
  );
}

export function SupportEmployeeDashboard() {
  return (
    <div className="space-y-6">
      <Header title="Support Dashboard" />
      <PreviewNote text="Preview: this is how the support queue will look. It fills in once support tickets are routed to you." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Open tickets" value="—" icon={Clock3} />
        <StatCard label="Waiting on you" value="—" icon={CalendarClock} />
        <StatCard label="Avg first response" value="—" icon={TrendingUp} />
        <StatCard label="Solved this week" value="—" icon={Target} />
      </div>
      <SectionCard title="Support queue"><GhostTable cols={["Ticket", "Client", "Priority", "Status", "Updated"]} rows={5} /></SectionCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Recent client messages"><GhostTable cols={["From", "Message", "Received"]} rows={3} /></SectionCard>
        <SectionCard title="Knowledge base shortcuts"><GhostTable cols={["Article", "Used"]} rows={3} /></SectionCard>
      </div>
    </div>
  );
}

export function EmployeePlaceholder({ title }: { title: string }) {
  return <div className="space-y-6"><Header title={title} /><SectionCard title="Coming Soon"><EmptyLine label="This employee-only section is available and will be connected to live workflow data next." /></SectionCard></div>;
}
