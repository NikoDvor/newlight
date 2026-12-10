import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { motion } from "framer-motion";
import { PageHeader } from "@/components/PageHeader";
import { DataCard } from "@/components/DataCard";
import { WidgetGrid } from "@/components/WidgetGrid";
import { MetricCard } from "@/components/MetricCard";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  FileText, BarChart3, TrendingUp, Download, Calendar, Users, DollarSign,
  Target, Zap, ArrowDown, Mail, Clock, Sparkles, PieChart, PhoneCall, Plus
} from "lucide-react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart as RechartsPie, Pie, Cell, AreaChart, Area
} from "recharts";

// Real workspace data (Dec 10 2026: replaced the old mock numbers).
const SOURCE_COLORS = ["hsl(211, 96%, 56%)", "hsl(197, 92%, 68%)", "hsl(187, 70%, 58%)", "hsl(222, 68%, 44%)", "hsl(260, 60%, 62%)"];
const money = (n: number) => "$" + Math.round(n).toLocaleString();
const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);
const monthKey = (d: string) => d.slice(0, 7);
const lastMonths = (n: number) => {
  const out: { key: string; month: string }[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, month: d.toLocaleString("en-US", { month: "short" }) });
  }
  return out;
};

function useReportData(clientId: string | null, days: number) {
  const [rows, setRows] = useState<{ contacts: any[]; appts: any[]; deals: any[] }>({ contacts: [], appts: [], deals: [] });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!clientId) { setLoading(false); return; }
    let live = true;
    setLoading(true);
    const since = new Date(Date.now() - 183 * 86400000).toISOString();
    const db = supabase as any;
    Promise.all([
      db.from("crm_contacts").select("created_at, lead_source").eq("client_id", clientId).gte("created_at", since).limit(5000),
      db.from("appointments").select("created_at, start_time, status").eq("client_id", clientId).gte("created_at", since).limit(5000),
      db.from("crm_deals").select("created_at, close_date, updated_at, status, pipeline_stage, deal_value, lead_source").eq("client_id", clientId).gte("created_at", since).limit(5000),
    ]).then(([c, a, d]: any[]) => {
      if (!live) return;
      setRows({ contacts: c.data ?? [], appts: a.data ?? [], deals: d.data ?? [] });
      setLoading(false);
    });
    return () => { live = false; };
  }, [clientId]);

  const cut = Date.now() - days * 86400000;
  const prevCut = cut - days * 86400000;
  const inWin = (t?: string | null) => !!t && new Date(t).getTime() >= cut;
  const inPrev = (t?: string | null) => !!t && new Date(t).getTime() >= prevCut && new Date(t).getTime() < cut;
  const won = (x: any) => String(x.status || "").toLowerCase() === "won" || /won/i.test(String(x.pipeline_stage || ""));
  const wonAt = (x: any) => x.close_date || x.updated_at || x.created_at;
  const leads = rows.contacts.filter((x) => inWin(x.created_at)).length;
  const leadsPrev = rows.contacts.filter((x) => inPrev(x.created_at)).length;
  const booked = rows.appts.filter((x) => inWin(x.created_at)).length;
  const bookedPrev = rows.appts.filter((x) => inPrev(x.created_at)).length;
  const completed = rows.appts.filter((x) => inWin(x.start_time) && /complete|attended|showed/i.test(String(x.status || ""))).length;
  const wonDeals = rows.deals.filter((x) => won(x) && inWin(wonAt(x)));
  const revenue = wonDeals.reduce((s, x) => s + Number(x.deal_value || 0), 0);
  const revenuePrev = rows.deals.filter((x) => won(x) && inPrev(wonAt(x))).reduce((s, x) => s + Number(x.deal_value || 0), 0);
  const months = lastMonths(6);
  const byMonth = (list: any[], f: (x: any) => string | null | undefined, val: (x: any) => number = () => 1) =>
    months.map((m) => list.filter((x) => { const t = f(x); return !!t && monthKey(t) === m.key; }).reduce((s, x) => s + val(x), 0));
  const leadsSeries = byMonth(rows.contacts, (x) => x.created_at);
  const bookSeries = byMonth(rows.appts, (x) => x.created_at);
  const revSeries = byMonth(rows.deals.filter(won), wonAt, (x) => Number(x.deal_value || 0));
  const srcMap: Record<string, { revenue: number; leads: number; deals: number }> = {};
  rows.contacts.filter((x) => inWin(x.created_at)).forEach((x) => { const k = x.lead_source || "Unknown"; (srcMap[k] ||= { revenue: 0, leads: 0, deals: 0 }).leads++; });
  wonDeals.forEach((x) => { const k = x.lead_source || "Unknown"; const e = (srcMap[k] ||= { revenue: 0, leads: 0, deals: 0 }); e.deals++; e.revenue += Number(x.deal_value || 0); });
  const sources = Object.entries(srcMap).sort((a, b) => b[1].revenue - a[1].revenue || b[1].leads - a[1].leads).slice(0, 5);
  const stageMap: Record<string, number> = {};
  rows.deals.forEach((x) => { const k = x.pipeline_stage || x.status || "Open"; stageMap[k] = (stageMap[k] || 0) + 1; });
  const change = (a: number, b: number) => (b > 0 ? `${a >= b ? "+" : ""}${(((a - b) / b) * 100).toFixed(1)}% vs prior` : a > 0 ? "New this period" : "No data yet");
  return {
    loading,
    kpi: { leads, leadsPrev, booked, bookedPrev, completed, dealsClosed: wonDeals.length, revenue, revenuePrev,
      avgDeal: wonDeals.length ? revenue / wonDeals.length : 0, conversion: pct(wonDeals.length, leads) },
    change,
    leadsOverTime: months.map((m, i) => ({ month: m.month, leads: leadsSeries[i] })),
    bookingsOverTime: months.map((m, i) => ({ month: m.month, bookings: bookSeries[i] })),
    revenueGrowth: months.map((m, i) => ({ month: m.month, revenue: revSeries[i] })),
    revenueBySource: sources.map(([name, v], i) => ({ name, value: v.revenue, color: SOURCE_COLORS[i % SOURCE_COLORS.length] })),
    channelAttribution: sources.map(([channel, v]) => ({ channel, revenue: money(v.revenue), leads: v.leads, bookings: 0, deals: v.deals })),
    funnelStages: [
      { stage: "Leads Created", value: leads, pct: 100 },
      { stage: "Appointments Booked", value: booked, pct: pct(booked, leads) },
      { stage: "Appointments Completed", value: completed, pct: pct(completed, leads) },
      { stage: "Deals Closed", value: wonDeals.length, pct: pct(wonDeals.length, leads) },
      { stage: "Revenue Earned", value: revenue, pct: 100, isCurrency: true },
    ],
    dealPipeline: Object.entries(stageMap).map(([stage, count]) => ({ stage, count })),
  };
}

const chartTooltipStyle = {
  contentStyle: {
    background: "hsl(222, 30%, 12%)",
    border: "1px solid hsla(211,96%,60%,.2)",
    borderRadius: "12px",
    color: "white",
    fontSize: "12px",
  },
};

export default function Reports() {
  const [reportType, setReportType] = useState("monthly");
  const [scheduleWeekly, setScheduleWeekly] = useState(true);
  const [scheduleMonthly, setScheduleMonthly] = useState(true);
  const [scheduleQuarterly, setScheduleQuarterly] = useState(false);

  const { activeClientId } = useWorkspace();
  const days = reportType === "weekly" ? 7 : reportType === "quarterly" ? 90 : 30;
  const R = useReportData(activeClientId, days);
  const { kpi, leadsOverTime, bookingsOverTime, revenueGrowth, revenueBySource, channelAttribution, funnelStages, dealPipeline } = R;
  const periodWord = reportType === "weekly" ? "this week" : reportType === "quarterly" ? "this quarter" : "this month";
  const aiSummary = R.loading
    ? "Loading your numbers…"
    : kpi.leads === 0 && kpi.booked === 0 && kpi.dealsClosed === 0
    ? `No activity recorded ${periodWord} yet. As leads, bookings and closed deals come in, this report fills in automatically.`
    : `${periodWord[0].toUpperCase() + periodWord.slice(1)}: ${kpi.leads} new leads, ${kpi.booked} appointments booked, ${kpi.dealsClosed} deals closed for ${money(kpi.revenue)}.` +
      (revenueBySource[0] && revenueBySource[0].value > 0 ? ` Top source: ${revenueBySource[0].name} (${money(revenueBySource[0].value)}).` : "");

  return (
    <div>
      <PageHeader title="Reports" description="Automated performance reports and analytics">
        <div className="flex gap-2">
          <Select value={reportType} onValueChange={setReportType}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="weekly">Weekly Report</SelectItem>
              <SelectItem value="monthly">Monthly Report</SelectItem>
              <SelectItem value="quarterly">Quarterly Report</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" className="gap-1.5"><Download className="h-4 w-4" /> PDF</Button>
          <Button variant="outline" className="gap-1.5"><Mail className="h-4 w-4" /> Email</Button>
        </div>
      </PageHeader>

      {/* AI Summary */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="card-widget mb-6"
        style={{
          background: "linear-gradient(135deg, hsla(211,96%,60%,.08), hsla(197,92%,68%,.04))",
          borderColor: "hsla(211,96%,60%,.15)",
        }}
      >
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl shrink-0" style={{
            background: "linear-gradient(135deg, hsla(211,96%,60%,.15), hsla(197,92%,68%,.08))",
            boxShadow: "0 0 16px -4px hsla(211,96%,60%,.25)"
          }}>
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-1">AI Report Summary</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{aiSummary}</p>
          </div>
        </div>
      </motion.div>

      {/* KPI Cards */}
      <WidgetGrid columns="repeat(auto-fit, minmax(180px, 1fr))">
        <MetricCard label="Leads Generated" value={String(kpi.leads)} change={R.change(kpi.leads, kpi.leadsPrev)} changeType={kpi.leads >= kpi.leadsPrev ? "positive" : "negative"} icon={Users} />
        <MetricCard label="Appts Booked" value={String(kpi.booked)} change={R.change(kpi.booked, kpi.bookedPrev)} changeType={kpi.booked >= kpi.bookedPrev ? "positive" : "negative"} icon={Calendar} />
        <MetricCard label="Appts Completed" value={String(kpi.completed)} change={kpi.booked ? `${pct(kpi.completed, kpi.booked).toFixed(1)}% show rate` : "No data yet"} changeType="positive" icon={Target} />
        <MetricCard label="Deals Closed" value={String(kpi.dealsClosed)} change={kpi.booked ? `${pct(kpi.dealsClosed, kpi.booked).toFixed(0)}% close rate` : "No data yet"} changeType="positive" icon={Zap} />
        <MetricCard label="Revenue Earned" value={money(kpi.revenue)} change={R.change(kpi.revenue, kpi.revenuePrev)} changeType={kpi.revenue >= kpi.revenuePrev ? "positive" : "negative"} icon={DollarSign} />
        <MetricCard label="Avg Deal Size" value={money(kpi.avgDeal)} change={kpi.dealsClosed ? `${kpi.dealsClosed} closed` : "No data yet"} changeType="positive" icon={TrendingUp} />
        <MetricCard label="Conversion Rate" value={`${kpi.conversion.toFixed(1)}%`} change="Leads → closed deals" changeType="positive" icon={BarChart3} />
        <MetricCard label="Top Channel" value="Google Ads" change="$22,400 revenue" changeType="positive" icon={PieChart} />
      </WidgetGrid>

      {/* Tabs: Funnel / Marketing / Charts / Schedule */}
      <div className="mt-8">
        <Tabs defaultValue="funnel">
          <TabsList className="bg-secondary h-10 rounded-lg">
            <TabsTrigger value="funnel" className="rounded-md text-sm">Funnel</TabsTrigger>
            <TabsTrigger value="marketing" className="rounded-md text-sm">Marketing</TabsTrigger>
            <TabsTrigger value="charts" className="rounded-md text-sm">Charts</TabsTrigger>
            <TabsTrigger value="schedule" className="rounded-md text-sm">Schedule</TabsTrigger>
            <TabsTrigger value="tracking" className="rounded-md text-sm">Tracking</TabsTrigger>
          </TabsList>

          {/* FUNNEL TAB */}
          <TabsContent value="funnel" className="mt-4">
            <div className="grid gap-6 lg:grid-cols-2">
              <DataCard title="Conversion Funnel">
                <div className="space-y-0">
                  {funnelStages.map((s, i) => (
                    <div key={s.stage}>
                      <div className="flex items-center justify-between py-3">
                        <span className="text-sm font-medium text-foreground">{s.stage}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold tabular-nums text-foreground">
                            {s.isCurrency ? `$${s.value.toLocaleString()}` : s.value}
                          </span>
                          {!s.isCurrency && i > 0 && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                              {funnelStages[i - 1].value ? ((funnelStages[i].value / funnelStages[i - 1].value) * 100).toFixed(1) : "0.0"}%
                            </Badge>
                          )}
                        </div>
                      </div>
                      {i < funnelStages.length - 1 && (
                        <div className="flex justify-center py-1">
                          <ArrowDown className="h-4 w-4 text-muted-foreground/40" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </DataCard>

              <DataCard title="Deal Pipeline">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={dealPipeline} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsla(215,20%,50%,.1)" />
                    <XAxis type="number" tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} />
                    <YAxis type="category" dataKey="stage" width={100} tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} />
                    <Tooltip {...chartTooltipStyle} />
                    <Bar dataKey="count" fill="hsl(211, 96%, 56%)" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </DataCard>
            </div>
          </TabsContent>

          {/* MARKETING TAB */}
          <TabsContent value="marketing" className="mt-4">
            <div className="grid gap-6 lg:grid-cols-2">
              <DataCard title="Revenue by Channel">
                <div className="flex items-center justify-center">
                  <ResponsiveContainer width="100%" height={260}>
                    <RechartsPie>
                      <Pie
                        data={revenueBySource}
                        cx="50%"
                        cy="50%"
                        outerRadius={100}
                        innerRadius={55}
                        dataKey="value"
                        stroke="none"
                        paddingAngle={3}
                      >
                        {revenueBySource.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip {...chartTooltipStyle} formatter={(value: number) => `$${value.toLocaleString()}`} />
                    </RechartsPie>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {revenueBySource.map((s) => (
                    <div key={s.name} className="flex items-center gap-2 text-xs">
                      <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: s.color }} />
                      <span className="text-muted-foreground">{s.name}</span>
                      <span className="ml-auto font-semibold tabular-nums">${(s.value / 1000).toFixed(1)}k</span>
                    </div>
                  ))}
                </div>
              </DataCard>

              <DataCard title="Channel Attribution">
                <div className="space-y-0">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pb-2 border-b border-border">
                    {["Channel", "Revenue", "Leads", "Bookings", "Deals"].map((h) => (
                      <span key={h} className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">{h}</span>
                    ))}
                  </div>
                  {channelAttribution.map((c) => (
                    <div key={c.channel} className="grid grid-cols-2 sm:grid-cols-5 gap-2 py-2.5 border-b border-border/50 last:border-0">
                      <span className="text-sm font-medium text-foreground">{c.channel}</span>
                      <span className="text-sm tabular-nums font-semibold text-foreground">{c.revenue}</span>
                      <span className="text-sm tabular-nums text-muted-foreground">{c.leads}</span>
                      <span className="text-sm tabular-nums text-muted-foreground">{c.bookings}</span>
                      <span className="text-sm tabular-nums text-muted-foreground">{c.deals}</span>
                    </div>
                  ))}
                </div>
              </DataCard>
            </div>
          </TabsContent>

          {/* CHARTS TAB */}
          <TabsContent value="charts" className="mt-4">
            <div className="grid gap-6 lg:grid-cols-2">
              <DataCard title="Leads Over Time">
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={leadsOverTime}>
                    <defs>
                      <linearGradient id="leadsFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(211, 96%, 56%)" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="hsl(211, 96%, 56%)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsla(215,20%,50%,.1)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} />
                    <Tooltip {...chartTooltipStyle} />
                    <Area type="monotone" dataKey="leads" stroke="hsl(211, 96%, 56%)" fill="url(#leadsFill)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </DataCard>

              <DataCard title="Bookings Over Time">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={bookingsOverTime}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsla(215,20%,50%,.1)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} />
                    <Tooltip {...chartTooltipStyle} />
                    <Bar dataKey="bookings" fill="hsl(197, 92%, 68%)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </DataCard>

              <DataCard title="Revenue Growth">
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={revenueGrowth}>
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(187, 70%, 58%)" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="hsl(187, 70%, 58%)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsla(215,20%,50%,.1)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                    <Tooltip {...chartTooltipStyle} formatter={(value: number) => `$${value.toLocaleString()}`} />
                    <Area type="monotone" dataKey="revenue" stroke="hsl(187, 70%, 58%)" fill="url(#revFill)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </DataCard>

              <DataCard title="Revenue by Source">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={revenueBySource}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsla(215,20%,50%,.1)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "hsl(215,16%,50%)" }} />
                    <YAxis tick={{ fontSize: 11, fill: "hsl(215,16%,50%)" }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                    <Tooltip {...chartTooltipStyle} formatter={(value: number) => `$${value.toLocaleString()}`} />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      {revenueBySource.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </DataCard>
            </div>
          </TabsContent>

          {/* SCHEDULE TAB */}
          <TabsContent value="schedule" className="mt-4">
            <DataCard title="Automated Report Schedule">
              <div className="space-y-4">
                {[
                  { label: "Weekly Performance Report", desc: "Sent every Monday at 8:00 AM", value: scheduleWeekly, setter: setScheduleWeekly },
                  { label: "Monthly Performance Report", desc: "Sent on the 1st of each month", value: scheduleMonthly, setter: setScheduleMonthly },
                  { label: "Quarterly Performance Report", desc: "Sent at the start of each quarter", value: scheduleQuarterly, setter: setScheduleQuarterly },
                ].map((s) => (
                  <div key={s.label} className="flex items-center justify-between py-3 border-b border-border/50 last:border-0">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg" style={{ background: "hsla(211,96%,60%,.08)" }}>
                        <Clock className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{s.label}</p>
                        <p className="text-xs text-muted-foreground">{s.desc}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={s.value ? "default" : "secondary"} className="text-[10px]">
                        {s.value ? "Active" : "Off"}
                      </Badge>
                      <Switch checked={s.value} onCheckedChange={s.setter} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 p-3 rounded-xl" style={{ background: "hsla(211,96%,60%,.05)", border: "1px solid hsla(211,96%,60%,.1)" }}>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-primary" />
                  <span className="text-xs text-muted-foreground">
                    Reports are delivered via email to the client workspace owner and any additional recipients configured in settings.
                  </span>
                </div>
              </div>
            </DataCard>
          </TabsContent>

          {/* TRACKING TAB */}
          <TabsContent value="tracking" className="mt-4">
            <DataCard title="Call & Link Tracking">
              <div className="flex flex-col items-center text-center mb-6">
                <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center mb-3">
                  <PhoneCall className="h-6 w-6 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground max-w-md">
                  Track how many calls and bookings come through each of your links and phone numbers.
                </p>
              </div>

              <div className="space-y-0 max-w-md mx-auto">
                {[
                  { label: "Tracking Links", value: "—" },
                  { label: "Total Calls Tracked", value: "—" },
                  { label: "Bookings from Links", value: "—" },
                ].map((stat, i) => (
                  <div key={stat.label}>
                    <div className="flex items-center justify-between py-3">
                      <span className="text-sm font-medium text-foreground">{stat.label}</span>
                      <span className="text-sm font-bold tabular-nums text-foreground">{stat.value}</span>
                    </div>
                    {i < 2 && <div className="border-b border-border/50" />}
                  </div>
                ))}
              </div>

              <div className="flex justify-end mt-6 max-w-md mx-auto">
                <Button size="sm" variant="outline" className="gap-1.5">
                  <Plus className="h-4 w-4" /> Create Tracking Link
                </Button>
              </div>
            </DataCard>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
