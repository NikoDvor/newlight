// Positions & Access (Dec 15 2026): the firm's team by position and what each position can open.
// The roster comes from Form 4 (Team & pay). Adding people and sending invites from here comes next.
import { useEffect, useMemo, useState } from "react";
import { Eye, UserPlus } from "lucide-react";
import { NewLightHero } from "@/components/admin/NewLightHero";
import { supabase } from "@/integrations/supabase/client";
import { getAccountScope } from "@/lib/accountScope";
import { ALL_ACCESS, firmNav, firmPositions, positionAccess } from "@/lib/firmModules";
import { setViewAs, useViewAs } from "@/lib/firmViewAs";

interface Person { name: string; email: string; role: string; license?: string; states?: string }

export default function FirmPositions() {
  const scope = getAccountScope()!;
  const viewAs = useViewAs();
  const [team, setTeam] = useState<Person[] | null>(null);

  useEffect(() => {
    (supabase as any).from("activation_drafts").select("form_data").eq("draft_name", "firm-form-4").maybeSingle()
      .then(({ data }: any) => setTeam(((data?.form_data?.firm4?.team || []) as Person[]).filter((p) => p.name || p.email)));
  }, []);

  const positions = useMemo(() => firmPositions(scope.firmType), [scope.firmType]);
  const pkgModules = useMemo(() => firmNav(scope.firmType, scope.steps).flatMap((g) => g.modules), [scope.firmType, scope.steps]);
  const people = (p: string) => (team || []).filter((x) => x.role === p);
  const unplaced = (team || []).filter((x) => !positions.includes(x.role));

  return (
    <div className="space-y-6">
      <NewLightHero title="Positions & Access" subtitle="Your team by position. Each position opens only what the job needs.">
        <button disabled title="Coming next: add people and send their invites from here" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white opacity-60" style={{ background: "linear-gradient(135deg, hsl(211 96% 55%), hsl(197 92% 50%))" }}>
          <UserPlus className="h-3.5 w-3.5" /> Add person
        </button>
      </NewLightHero>

      <div className="rounded-2xl border border-white/10 p-4 sm:p-5" style={{ background: "hsla(218,42%,10%,.7)" }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-semibold text-white">Team</p>
          <p className="text-[11px] text-white/40">From Form 4 · invites and changes from here come next</p>
        </div>
        {team === null ? <p className="mt-3 text-sm text-white/40">Loading…</p> : team.length === 0 ? (
          <p className="mt-3 text-sm text-white/45">No one added yet. The team entered on Form 4 shows here.</p>
        ) : (
          <div className="mt-3 divide-y divide-white/5">
            {team.map((p, i) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm text-white">{p.name || p.email}</p>
                  <p className="truncate text-xs text-white/45">{[p.email, p.license, p.states].filter(Boolean).join(" · ")}</p>
                </div>
                <span className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-white/70">{p.role || "No position"}</span>
              </div>
            ))}
          </div>
        )}
        {unplaced.length > 0 && <p className="mt-2 text-[11px] text-amber-200/80">{unplaced.length} {unplaced.length === 1 ? "person has" : "people have"} a position that isn't on the list below.</p>}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {positions.map((p) => {
          const { access, why } = positionAccess(p);
          const mods = access === ALL_ACCESS ? pkgModules : pkgModules.filter((m) => access.includes(m.key));
          const ppl = people(p);
          const active = viewAs === p;
          return (
            <div key={p} className={`rounded-2xl border p-4 sm:p-5 ${active ? "border-amber-400/40" : "border-white/10"}`} style={{ background: "hsla(218,42%,10%,.7)" }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{p}</p>
                  <p className="mt-0.5 text-xs text-white/50">{why}</p>
                </div>
                <button onClick={() => setViewAs(active ? null : p)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${active ? "border-amber-400/40 text-amber-200" : "border-white/15 text-white/70 hover:text-white"}`}>
                  <Eye className="h-3.5 w-3.5" /> {active ? "Stop preview" : "Preview"}
                </button>
              </div>
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-white/40">
                {access === ALL_ACCESS ? "Everything in the package" : `${mods.length} module${mods.length === 1 ? "" : "s"}`}
                {ppl.length > 0 && <span className="ml-2 normal-case tracking-normal text-white/50">· {ppl.map((x) => x.name || x.email).join(", ")}</span>}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {mods.map((m) => (
                  <span key={m.key} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-white/70" style={{ background: "hsla(211,96%,56%,.08)" }}>
                    <m.icon className="h-3 w-3 text-[hsl(var(--nl-neon))]" />{m.title}
                  </span>
                ))}
                {mods.length === 0 && <span className="text-[11px] text-white/40">Nothing in this package yet.</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
