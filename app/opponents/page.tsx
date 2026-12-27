import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AddOpponent } from "@/components/scouting/add-opponent";
import { PageHeader } from "@/components/ui/layout";
import { pct } from "@/lib/analysis/format";
import { computeTeamMetrics } from "@/lib/analysis/team-metrics";
import { isDemoTeam } from "@/lib/demo/demo";
import { divisionLabel } from "@/lib/domain/game";
import { activeTeam } from "@/lib/server/active-team";
import { readSettings } from "@/lib/server/settings";
import { listMatches, listOpponents } from "@/lib/server/store";

export const metadata: Metadata = { title: "Rakipler" };

const key = (name: string, tag?: string) => `${name}#${tag ?? ""}`.toLocaleLowerCase("en");

export default async function OpponentsPage() {
  const opponents = listOpponents();
  const own = await activeTeam();

  // Kendi maçlarında karşılaşılan ama henüz eklenmemiş takımlar
  const known = new Set(opponents.flatMap((o) => [key(o.name, o.tag), key(o.name)]));
  const met = new Map<string, { name: string; tag?: string }>();
  if (own && !isDemoTeam(own.id))
    for (const m of listMatches(own.id))
      if (m.source === "henrikdev" && m.opponentTag && !known.has(key(m.opponent, m.opponentTag)))
        met.set(key(m.opponent, m.opponentTag), { name: m.opponent, tag: m.opponentTag });

  return (
    <>
      <PageHeader
        title="Rakipler"
        description="Sıradaki rakibin maçlarını ekleyin; zayıf yanlarından bir oyun planı ve playoff için harita yasaklama sırası çıkarılsın."
      />
      {opponents.length > 0 && (
        <ul className="mb-8 divide-y divide-line rounded-xl border border-line bg-surface">
          {opponents.map((o) => {
            const metrics = computeTeamMetrics(listMatches(o.id));
            return (
              <li key={o.id} className="relative flex items-center gap-4 px-5 py-4 hover:bg-sunken">
                <span className="min-w-0 flex-1">
                  <Link href={`/opponents/${o.id}`} className="text-lg font-bold wide after:absolute after:inset-0">
                    {o.name}
                  </Link>
                  <span className="block text-sm text-ink-2">
                    {[o.tag && `#${o.tag}`, divisionLabel(o.division)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-right text-[0.9375rem] tabular-nums">
                  {metrics.matches === 0 ? (
                    <span className="text-ink-2">Maç yok</span>
                  ) : (
                    <>
                      {metrics.wins} galibiyet, {metrics.losses} mağlubiyet
                      <span className="block text-sm text-ink-2">roundların {pct(metrics.rates.round.value)} kadarı</span>
                    </>
                  )}
                </span>
                <ChevronRight aria-hidden className="size-5 text-ink-3" />
              </li>
            );
          })}
        </ul>
      )}
      <AddOpponent canSync={Boolean(readSettings().apiKey)} met={[...met.values()].slice(0, 12)} />
    </>
  );
}
