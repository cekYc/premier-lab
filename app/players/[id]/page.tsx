import Link from "next/link";
import { notFound } from "next/navigation";
import { MiniBar, PlayerRadar } from "@/components/charts";
import FindingCard from "@/components/finding-card";
import SeasonFilter from "@/components/season-filter";
import { Card, Section, StatBox } from "@/components/ui";
import {
  computePlayerMetrics,
  num,
  pct,
  ROLE_EXPECTATIONS,
} from "@/lib/analysis/metrics";
import { diagnosePlayers } from "@/lib/analysis/weaknesses";
import { activeTeam } from "@/lib/active-team";
import { filterBySeason, listSeasons } from "@/lib/seasons";
import { listMatches } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ season?: string }>;
}) {
  const { id } = await params;
  const { season } = await searchParams;
  const team = await activeTeam();
  if (!team) notFound();
  const player = team.players.find((p) => p.id === id);
  if (!player) notFound();

  const allMatches = listMatches(team.id);
  const seasons = listSeasons(allMatches);
  const matches = filterBySeason(allMatches, season);
  const pms = computePlayerMetrics(team, matches);
  const pm = pms.find((x) => x.player.id === id)!;
  const findings = diagnosePlayers(pms).filter((f) => f.playerId === id);
  const exp = ROLE_EXPECTATIONS[player.role];

  const playerRows = matches
    .map((m) => ({ m, ps: m.playerStats.find((p) => p.playerId === id) }))
    .filter((r) => r.ps);

  return (
    <div>
      <Link href="/" className="text-sm text-muted hover:text-foreground">
        ← Rapora dön
      </Link>
      <div className="mt-2 flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold">{player.name}</h1>
        {player.tag && <span className="font-mono text-sm text-muted">#{player.tag}</span>}
        <span className="rounded bg-card px-2 py-0.5 text-xs text-muted">{exp.label}</span>
        {player.agentPool.length > 0 && (
          <span className="text-xs text-muted">{player.agentPool.join(" · ")}</span>
        )}
      </div>

      {seasons.length > 0 && (
        <div className="mt-4">
          <SeasonFilter seasons={seasons} current={season} basePath={`/players/${id}`} />
        </div>
      )}

      {pm.games === 0 ? (
        <p className="mt-8 text-muted">Bu oyuncu için henüz maç verisi yok.</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatBox label="Maç" value={String(pm.games)} sub={`${pm.roundsPlayed} round`} />
            <StatBox label="ACS" value={num(pm.acs.value, 0)} />
            <StatBox label="K/D" value={num(pm.kd, 2)} sub={`${pm.kills}/${pm.deaths}/${pm.assists}`} />
            <StatBox label="ADR" value={num(pm.adr.value, 0)} />
            <StatBox label="HS%" value={`${num(pm.hsPct.value, 0)}%`} />
            <StatBox label="KAST" value={`${num(pm.kast.value, 0)}%`} />
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Card title="Profil radarı (0-100, lig geneli ölçek)">
              {pm.radar ? (
                <PlayerRadar data={pm.radar} />
              ) : (
                <p className="py-10 text-center text-sm text-muted">Radar için veri yetersiz.</p>
              )}
            </Card>
            <Card title="Mekanik ↔ Oyun bilgisi ayrımı">
              <p className="text-sm leading-relaxed text-muted">
                Yüksek HS% bazen aim değil, crosshair yerleşimi (bilgi) demektir. Bu iki
                skor darboğazın hangisi olduğunu söyler: hangisi düşükse antrenman oraya.
              </p>
              <div className="mt-4 space-y-3">
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <span>Mekanik (HS%, ADR, multikill)</span>
                    <span className="font-mono">{num(pm.mechanics, 0)}</span>
                  </div>
                  <MiniBar value={pm.mechanics} />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <span>Oyun bilgisi (KAST, FD kaçınma, takas edilebilirlik)</span>
                    <span className="font-mono">{num(pm.gameSense, 0)}</span>
                  </div>
                  <MiniBar value={pm.gameSense} />
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded bg-surface p-2">
                  <div className="text-[11px] text-muted">FK / round</div>
                  <div className="font-mono">{num(pm.fkPerRound.value, 3)}</div>
                </div>
                <div className="rounded bg-surface p-2">
                  <div className="text-[11px] text-muted">
                    FD / round <span className="text-warn">(rol eşiği ≤{exp.fdPerRoundMax})</span>
                  </div>
                  <div className={`font-mono ${pm.fdPerRound.value !== null && pm.fdPerRound.value > exp.fdPerRoundMax ? "text-accent" : ""}`}>
                    {num(pm.fdPerRound.value, 3)}
                  </div>
                </div>
                <div className="rounded bg-surface p-2">
                  <div className="text-[11px] text-muted">Ölümlerin takas edilme oranı</div>
                  <div className="font-mono">{pct(pm.tradedDeathPct.value)}</div>
                </div>
                <div className="rounded bg-surface p-2">
                  <div className="text-[11px] text-muted">Clutch (1vX)</div>
                  <div className="font-mono">
                    {pm.clutch.attempts > 0
                      ? `${pm.clutch.wins}/${pm.clutch.attempts} (${pct(pm.clutch.wins / pm.clutch.attempts)})`
                      : "—"}
                  </div>
                </div>
                <div className="rounded bg-surface p-2">
                  <div className="text-[11px] text-muted">Multikill / maç (3K+)</div>
                  <div className="font-mono">{num(pm.multikillsPerMatch.value, 2)}</div>
                </div>
                <div className="rounded bg-surface p-2">
                  <div className="text-[11px] text-muted">Hasar / 1000 kredi</div>
                  <div className="font-mono">{num(pm.econEfficiency.value, 0)}</div>
                </div>
              </div>
            </Card>
          </div>

          {findings.length > 0 && (
            <Section title="Bu oyuncu için bulgular">
              <div className="grid gap-3 lg:grid-cols-2">
                {findings.map((f) => (
                  <FindingCard key={f.id} f={f} />
                ))}
              </div>
            </Section>
          )}

          <Section title="Maç geçmişi">
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-3 py-2">Tarih</th>
                    <th className="px-3 py-2">Harita</th>
                    <th className="px-3 py-2">Rakip</th>
                    <th className="px-3 py-2">Ajan</th>
                    <th className="px-3 py-2">K/D/A</th>
                    <th className="px-3 py-2">ACS</th>
                    <th className="px-3 py-2">ADR</th>
                    <th className="px-3 py-2">FK:FD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {playerRows.map(({ m, ps }) => (
                    <tr key={m.id} className="bg-card">
                      <td className="px-3 py-2 text-xs text-muted">
                        {new Date(m.date).toLocaleDateString("tr-TR")}
                      </td>
                      <td className="px-3 py-2">
                        {m.map}{" "}
                        <span className={`font-mono text-xs ${m.result === "win" ? "text-ok" : "text-accent"}`}>
                          {m.roundsWon}-{m.roundsLost}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-muted">{m.opponent}</td>
                      <td className="px-3 py-2 text-muted">{ps!.agent ?? "—"}</td>
                      <td className="px-3 py-2 font-mono">
                        {ps!.kills}/{ps!.deaths}/{ps!.assists}
                      </td>
                      <td className="px-3 py-2 font-mono">{ps!.acs ?? "—"}</td>
                      <td className="px-3 py-2 font-mono">{ps!.adr ?? "—"}</td>
                      <td className="px-3 py-2 font-mono">
                        {ps!.firstKills !== undefined ? `${ps!.firstKills}:${ps!.firstDeaths ?? 0}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
