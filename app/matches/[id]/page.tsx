import Link from "next/link";
import { notFound } from "next/navigation";
import VodPanel from "@/components/vod-panel";
import { Section } from "@/components/ui";
import { getMatch, getTeam } from "@/lib/store";

export const dynamic = "force-dynamic";

const BUY_TR: Record<string, string> = {
  pistol: "Pistol",
  eco: "Eco",
  force: "Force",
  full: "Full",
};

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const match = getMatch(id);
  if (!match) notFound();
  const team = getTeam(match.teamId);
  const isOpponent = team?.kind === "opponent";
  const backHref = isOpponent ? `/scouting/${team!.id}` : "/matches";

  const playerName = (pid: string) =>
    team?.players.find((p) => p.id === pid)?.name ??
    (pid.startsWith("guest:") ? pid.slice(6) : pid);

  return (
    <div>
      <Link href={backHref} className="text-sm text-muted hover:text-foreground">
        ← {isOpponent ? `${team!.name} raporuna dön` : "Maçlara dön"}
      </Link>
      <div className="mt-2 flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold">
          {match.map}{" "}
          <span className={`font-mono ${match.result === "win" ? "text-ok" : match.result === "loss" ? "text-accent" : "text-warn"}`}>
            {match.roundsWon}-{match.roundsLost}
          </span>
        </h1>
        <span className="text-muted">vs {match.opponent}</span>
        <span className="text-xs text-muted">
          {new Date(match.date).toLocaleDateString("tr-TR")} · {match.matchType}
          {isOpponent && " · rakip maçı (skor onların gözünden)"}
        </span>
        {(!match.rounds || match.rounds.length === 0) && (
          <Link
            href={`/matches/${match.id}/edit`}
            className="ml-auto rounded-md border border-line bg-card px-3 py-1.5 text-sm font-semibold hover:border-accent"
          >
            Düzenle
          </Link>
        )}
      </div>

      {/* VOD inceleme */}
      <div className="mt-5">
        <VodPanel matchId={match.id} vodUrl={match.vodUrl} notes={match.vodNotes ?? []} />
      </div>

      {/* Round dökümü */}
      {match.rounds && match.rounds.length > 0 && (
        <Section title="Round dökümü">
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Taraf</th>
                  <th className="px-3 py-2">Sonuç</th>
                  <th className="px-3 py-2">Buy</th>
                  <th className="px-3 py-2">Site</th>
                  <th className="px-3 py-2">Plant</th>
                  <th className="px-3 py-2">İlk kill</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {match.rounds.map((r) => (
                  <tr key={r.number} className="bg-card">
                    <td className="px-3 py-1.5 font-mono text-xs">{r.number}</td>
                    <td className="px-3 py-1.5 text-xs">
                      {r.side === "attack" ? "Saldırı" : "Savunma"}
                    </td>
                    <td className={`px-3 py-1.5 font-mono text-xs font-bold ${r.won ? "text-ok" : "text-accent"}`}>
                      {r.won ? "W" : "L"}
                    </td>
                    <td className="px-3 py-1.5 text-xs text-muted">
                      {r.ourBuy ? BUY_TR[r.ourBuy] : "—"}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-xs">{r.site ?? "—"}</td>
                    <td className="px-3 py-1.5 text-xs text-muted">
                      {r.plantedBy === "us" ? "Biz" : r.plantedBy === "them" ? "Rakip" : "—"}
                    </td>
                    <td className="px-3 py-1.5 text-xs">
                      {r.firstKillByUs === undefined ? (
                        <span className="text-muted">—</span>
                      ) : r.firstKillByUs ? (
                        <span className="text-ok">
                          Biz{r.firstKillPlayerId ? ` (${playerName(r.firstKillPlayerId)})` : ""}
                        </span>
                      ) : (
                        <span className="text-accent">
                          Rakip{r.firstDeathPlayerId ? ` (ölen: ${playerName(r.firstDeathPlayerId)})` : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {/* Oyuncu istatistikleri */}
      {match.playerStats.length > 0 && (
        <Section title="Oyuncu istatistikleri">
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-3 py-2">Oyuncu</th>
                  <th className="px-3 py-2">Ajan</th>
                  <th className="px-3 py-2">K/D/A</th>
                  <th className="px-3 py-2">ACS</th>
                  <th className="px-3 py-2">ADR</th>
                  <th className="px-3 py-2">HS%</th>
                  <th className="px-3 py-2">KAST</th>
                  <th className="px-3 py-2">FK:FD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {match.playerStats.map((ps) => (
                  <tr key={ps.playerId} className="bg-card">
                    <td className="px-3 py-2 font-semibold">{playerName(ps.playerId)}</td>
                    <td className="px-3 py-2 text-xs text-muted">{ps.agent ?? "—"}</td>
                    <td className="px-3 py-2 font-mono">
                      {ps.kills}/{ps.deaths}/{ps.assists}
                    </td>
                    <td className="px-3 py-2 font-mono">{ps.acs ?? "—"}</td>
                    <td className="px-3 py-2 font-mono">{ps.adr ?? "—"}</td>
                    <td className="px-3 py-2 font-mono">{ps.hsPct !== undefined ? `${ps.hsPct}%` : "—"}</td>
                    <td className="px-3 py-2 font-mono">{ps.kastPct !== undefined ? `${ps.kastPct}%` : "—"}</td>
                    <td className="px-3 py-2 font-mono">
                      {ps.firstKills !== undefined ? `${ps.firstKills}:${ps.firstDeaths ?? 0}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </div>
  );
}
