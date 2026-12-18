// Growth Studio (Dec 17 2026): the tools inside one growth module, for one client at a time. NewLight's team picks
// the client; inside a firm account it's the firm, with the access set at Activation Meeting (4) for this module:
// view (see everything), approve (also approve or ask for changes) or collaborate (also upload, add and edit).
// Tabs per module come from src/lib/studio.ts.
import { ContentVault } from "@/components/service/ContentVault";
import { useEffect, useMemo, useState } from "react";
import { Eye, Lock, PenLine, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import type { OutreachModule } from "@/lib/outreachModules";
import { getAccountScope } from "@/lib/accountScope";
import { studioFor } from "@/lib/studio";
import { moduleAccess, setModuleAccess, type Asset } from "@/lib/studioData";
import { loadServices, loadSvcClients, type SvcClient } from "@/lib/serviceData";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { stepOfModule } from "@/lib/serviceOps";
import Vault from "@/components/studio/Vault";
import RecordBoard from "@/components/studio/RecordBoard";
import Planner from "@/components/studio/Planner";
import Connections from "@/components/studio/Connections";
import FunnelMap from "@/components/studio/FunnelMap";
import VideoStudio from "@/components/studio/VideoStudio";

export interface StudioAccess { isStaff: boolean; canEdit: boolean; canReview: boolean; level: "staff" | "view" | "approve" | "collaborate" }
export const accessFor = (level: StudioAccess["level"]): StudioAccess => ({
  level, isStaff: level === "staff", canEdit: level === "staff" || level === "collaborate", canReview: level === "approve" || level === "collaborate",
});
const ACCESS_LABEL = { view: "View only", approve: "View and approve", collaborate: "Collaborate (upload, add, edit)" } as const;
const ACCESS_ICON = { view: Eye, approve: ShieldCheck, collaborate: PenLine } as const;
const KEY = (slug: string) => `nl-studio-client-${slug}`;

interface Pickable { id: string; name: string; demo: boolean }

export default function ModuleStudio({ m }: { m: OutreachModule }) {
  const scope = getAccountScope();
  const { isAdmin } = useWorkspace();
  const tabs = useMemo(() => { const t = studioFor(m.slug); return t.length && m.slug !== "market-research" ? [{ id: "approvals", label: "Approvals vault", type: "approvals" as const }, ...t] : t; }, [m.slug]);
  const [tab, setTab] = useState(tabs[0]?.id);
  const [clients, setClients] = useState<Pickable[] | null>(null);
  const [started, setStarted] = useState<Set<string>>(new Set());
  const [clientId, setClientId] = useState<string | null>(scope?.clientId || null);
  const [level, setLevel] = useState<StudioAccess["level"] | null>(scope ? null : "staff");
  const [clientLevel, setClientLevel] = useState<"view" | "approve" | "collaborate">("approve");
  const [videoAsset, setVideoAsset] = useState<Asset | null>(null);
  const [vaultTick, setVaultTick] = useState(0);
  const accent = (a: number) => `hsla(${m.hue},90%,62%,${a})`;

  useEffect(() => { setTab(tabs[0]?.id); }, [m.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  // NewLight's team: the clients on this module's step.
  useEffect(() => {
    if (scope) return;
    loadSvcClients().then(async (all) => {
      const live: Pickable[] = all.filter((c) => c.services.includes(m.slug as any)).map((c: SvcClient) => ({ id: c.id, name: c.name, demo: false }));
      // Demo and prospect-demo firm accounts on this step too, so the team can build examples and show prospects.
      const { data: demos } = await (supabase as any).from("clients").select("id, business_name, active_steps, is_demo").not("firm_type", "is", null).eq("is_demo", true).neq("status", "archived");
      const step = stepOfModule(m.slug);
      const on = [...live, ...((demos || []) as any[]).filter((d) => (d.active_steps || []).map(Number).includes(step) && !live.some((l) => l.id === d.id))
        .map((d) => ({ id: d.id, name: d.business_name, demo: true }))];
      setClients(on);
      const sv = await loadServices(on.map((c) => c.id)).catch(() => []);
      setStarted(new Set(sv.filter((s) => s.module === m.slug).map((s) => s.client_id)));
      const last = (() => { try { return localStorage.getItem(KEY(m.slug)); } catch { return null; } })();
      setClientId((cur) => (cur && on.some((c) => c.id === cur) ? cur : on.find((c) => c.id === last)?.id || on[0]?.id || null));
    }).catch(() => setClients([]));
  }, [m.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  // The access this client has on this module.
  useEffect(() => {
    if (!clientId) return;
    moduleAccess(clientId, m.slug).then((a) => { setClientLevel(a); if (scope) setLevel(isAdmin && !scope.readOnly ? "staff" : scope.readOnly ? "view" : a); }).catch(() => scope && setLevel(isAdmin ? "staff" : "view"));
  }, [clientId, m.slug, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const access = useMemo(() => accessFor(level || "view"), [level]);
  const current = tabs.find((t) => t.id === tab) || tabs[0];
  const pick = (id: string) => { setClientId(id); try { localStorage.setItem(KEY(m.slug), id); } catch { /* storage off */ } };
  const changeAccess = async (a: "view" | "approve" | "collaborate") => {
    if (!clientId) return;
    try { await setModuleAccess(clientId, m.slug, a); setClientLevel(a); toast.success(`${clients?.find((c) => c.id === clientId)?.name || "Client"}: ${ACCESS_LABEL[a].toLowerCase()} on ${m.title}`); }
    catch (e: any) { toast.error(e?.message || "Couldn't change access"); }
  };
  if (!tabs.length) return null;
  const LvlIcon = ACCESS_ICON[scope ? (level === "staff" || !level ? "view" : level) : clientLevel];

  return (
    <div className="mt-6 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-bold uppercase tracking-wider" style={{ color: accent(1) }}>{m.title} studio</p>
        {!scope && clients && clients.length > 0 && (
          <select value={clientId || ""} onChange={(e) => pick(e.target.value)} className="rounded-lg border border-white/10 bg-[#0b1220] px-2.5 py-1.5 text-xs text-white">
            {clients.filter((c) => !c.demo).map((c) => <option key={c.id} value={c.id}>{c.name}{started.has(c.id) ? "" : " (not started)"}</option>)}
            {clients.some((c) => c.demo) && <optgroup label="Demo accounts">{clients.filter((c) => c.demo).map((c) => <option key={c.id} value={c.id}>{/demo/i.test(c.name) ? c.name : `${c.name} (demo)`}</option>)}</optgroup>}
          </select>
        )}
        {!scope && clientId && started.has(clientId) && (
          <label className="flex items-center gap-1.5 text-[11px] text-white/55"><LvlIcon className="h-3.5 w-3.5" />Client access
            <select value={clientLevel} onChange={(e) => changeAccess(e.target.value as any)} className="rounded-md border border-white/10 bg-[#0b1220] px-1.5 py-1 text-[11px] text-white">
              {(["view", "approve", "collaborate"] as const).map((a) => <option key={a} value={a}>{ACCESS_LABEL[a]}</option>)}
            </select></label>
        )}
        {scope && level && <span className="flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 text-[11px] text-white/60"><LvlIcon className="h-3 w-3" />{ACCESS_LABEL[level === "staff" ? "collaborate" : level]}</span>}
      </div>
      <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${current.id === t.id ? "text-white" : "text-white/55 hover:text-white"}`}
            style={current.id === t.id ? { background: accent(0.18), boxShadow: `inset 0 0 0 1px ${accent(0.45)}` } : undefined}>{t.label}</button>
        ))}
      </div>

      {!scope && clients === null ? <p className="text-sm text-white/45">Loading clients…</p>
        : !clientId ? <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-6 text-sm text-white/55"><Lock className="mb-2 h-4 w-4" />No live client has {m.title} yet. The studio opens once a client on {m.step === "Step One" ? "Step One" : "Step Two"} is activated.</div>
        : !level ? <p className="text-sm text-white/45">Loading…</p>
        : current.type === "vault" ? <Vault clientId={clientId} module={m.slug} folders={current.folders} accept={current.accept} only={current.only} access={access} hue={m.hue} refreshKey={vaultTick}
            onOpenVideo={tabs.some((t) => t.type === "video") ? (a) => { setVideoAsset(a); setTab(tabs.find((t) => t.type === "video")!.id); } : undefined} />
        : current.type === "records" ? <RecordBoard clientId={clientId} module={m.slug} rk={current.rk} access={access} hue={m.hue} />
        : current.type === "planner" ? <Planner clientId={clientId} module={m.slug} rk={current.rk} access={access} hue={m.hue} />
        : current.type === "connections" ? <Connections clientId={clientId} platforms={current.platforms} access={access} />
        : current.type === "approvals" ? <ContentVault key={clientId} clientId={clientId} module={m.slug} compact />
        : current.type === "funnel" ? <FunnelMap clientId={clientId} module={m.slug} access={access} hue={m.hue} />
        : current.type === "video" ? <VideoStudio key={clientId} clientId={clientId} module={m.slug} access={access} hue={m.hue} openAsset={videoAsset} onSavedToVault={() => setVaultTick((n) => n + 1)} />
        : null}
    </div>
  );
}
