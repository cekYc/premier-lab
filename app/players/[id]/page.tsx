import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FindingList } from "@/components/analysis/finding";
import { SeasonFilter } from "@/components/analysis/season-filter";
import { Meter } from "@/components/charts/meter";
import { Result } from "@/components/matches/result";
import { EmptyState, PageHeader, Panel, Section, TableFrame, tableClass as t } from "@/components/ui/layout";
import { Term } from "@/components/ui/tip";
import { PLAYER_TYPICAL, ROLE_TYPICAL } from "@/lib/analysis/benchmarks";
import { diagnose } from "@/lib/analysis/findings";
import { DASH, num, pct, points } from "@/lib/analysis/format";
import { computePlayerMetrics } from "@/lib/analysis/player-metrics";
import { computeTeamMetrics } from "@/lib/analysis/team-metrics";
import { ROLE_LABEL } from "@/lib/domain/labels";
import { filterBySeason, listSeasons } from "@/lib/domain/seasons";
import { formatShortDate } from "@/lib/domain/time";
import type { Team } from "@/lib/domain/types";
import { listMatches, listOwnTeams } from "@/lib/server/store";

/** Bu kadar maçtan önce bulgu çıkmaması olağandır. */
const ENOUGH_MATCHES = 8;

/** Oyuncu, etkin olmayan takımınızda da olabilir; bağlantı yine açılmalı. */
const findTeam = (playerId: string): Team | undefined =>
  listOwnTeams().find((team) => team.players.some((p) => p.id === playerId));

export async function generateMetadata({ params }: PageProps<"/players/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: findTeam(id)?.players.find((p) => p.id === id)?.name ?? "Oyuncu" };
}

export default async function PlayerPage({ params, searchParams }: PageProps<"/players/[id]">) {
  const { id } = await params;
  const { season } = await searchParams;
  const team = findTeam(id);
  if (!team) notFound();

  const selected = typeof season === "string" ? season : undefined;
  const all = listMatches(team.id);
  const matches = filterBySeason(all, selected);
  const squad = computePlayerMetrics(team, matches);
  const metrics = squad.find((p) => p.player.id === id)!;
  const { player } = metrics;
  // Bütün takımla birlikte denetlenir: Özet'teki bulgularla aynı sonuç çıkar
  const findings = diagnose(computeTeamMetrics(matches), squad).filter((f) => f.playerId === id);
  const typical = ROLE_TYPICAL[player.role];
  const history = matches.flatMap((m) => {
    const stats = m.playerStats.find((s) => s.playerId === id);
    return stats ? [{ match: m, stats }] : [];
  });

  const facts: { label: string; help: string; value: string; note?: string }[] = [
    { label: "ACS", help: "Average Combat Score: hasar, kill ve asistin toplam puanı.", value: num(metrics.acs.value) },
    { label: "K/D", help: "Kill bölü ölüm.", value: num(metrics.kd, 2), note: `${metrics.kills} / ${metrics.deaths}` },
    { label: "ADR", help: "Round başına verilen ortalama hasar.", value: num(metrics.adr.value) },
    { label: "HS", help: "İsabetli atışların kaçı kafaya.", value: points(metrics.hsPct.value) },
    {
      label: "KAST",
      help: "Kill, asist, hayatta kalma ya da takastan en az birinin olduğu roundlar.",
      value: points(metrics.kast.value),
      note: `ortalama %${PLAYER_TYPICAL.kast}`,
    },
    {
      label: "İlk kill",
      help: "Kaç roundda ilk kill'i aldı.",
      value: pct(metrics.firstKill.value),
      note: `${ROLE_LABEL[player.role]} ortalaması ${pct(typical.firstKill)}`,
    },
    {
      label: "İlk ölüm",
      help: "Kaç roundda ilk ölen oldu.",
      value: pct(metrics.firstDeath.value),
      note: `${ROLE_LABEL[player.role]} ortalaması ${pct(typical.firstDeath)}`,
    },
    {
      label: "Takas edilen ölüm",
      help: "Ölümlerinin kaçında katil 5 saniye içinde öldürüldü.",
      value: pct(metrics.tradedDeath.value),
      note: `ortalama ${pct(PLAYER_TYPICAL.traded)}`,
    },
    {
      label: "Clutch",
      help: "Tek kaldığı roundlarda kazandığı. Beklenen, aynı 1vX durumlarında ortalama bir oyuncunun kazanacağı sayıdır.",
      value: metrics.clutch.den > 0 ? `${metrics.clutch.num}/${metrics.clutch.den}` : DASH,
      note: metrics.clutchExpected === null ? undefined : `beklenen ${num(metrics.clutchExpected, 1)}`,
    },
    {
      label: "Çoklu kill",
      help: "Maç başına 3 ve üzeri kill aldığı round sayısı.",
      value: num(metrics.multikillsPerMatch.value, 1),
      note: "maç başına",
    },
  ];

  return (
    <>
      <PageHeader
        back={{ href: "/players", label: "Oyuncular" }}
        title={player.name}
        description={[
          player.tag && `#${player.tag}`,
          ROLE_LABEL[player.role],
          player.agentPool.length > 0 && player.agentPool.join(", "),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <SeasonFilter seasons={listSeasons(all)} current={selected} path={`/players/${id}`} />
      </PageHeader>

      {metrics.matches === 0 ? (
        <EmptyState title="Bu oyuncunun istatistiği yok">
          <p>Maçlara oyuncu istatistikleri eklendiğinde bu sayfa dolar.</p>
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
            <Panel>
              <h2 className="text-lg">Profil</h2>
              <p className="mb-4 text-sm text-ink-2">50, rolünün ortalamasıdır.</p>
              <dl className="space-y-4">
                {metrics.profile.map((a) => (
                  <div key={a.key}>
                    <dt className="mb-1 text-[0.9375rem]">
                      <Term help={a.help}>
                        {a.label}
                      </Term>
                    </dt>
                    <dd>
                      <Meter value={a.value} label={a.label} />
                    </dd>
                  </div>
                ))}
              </dl>
              {metrics.imbalance && (
                <p className="mt-5 border-t border-line pt-4 text-[0.9375rem] text-ink-2">
                  {metrics.imbalance === "aim"
                    ? "Kararları nişanından belirgin iyi. Düzenli nişan antrenmanı en hızlı kazancı getirebilir."
                    : "Nişanı kararlarından belirgin iyi. Nişan çalışmak yerine kendi ölümlerini izlemek daha çok şey katabilir."}
                </p>
              )}
            </Panel>
            <Panel>
              <h2 className="mb-4 text-lg">
                {metrics.matches} maç, {metrics.rounds} round
              </h2>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
                {facts.map((f) => (
                  <div key={f.label}>
                    <dt className="text-sm text-ink-2">
                      <Term help={f.help}>
                        {f.label}
                      </Term>
                    </dt>
                    <dd className="text-2xl font-bold wide">{f.value}</dd>
                    {f.note && <dd className="text-sm text-ink-3">{f.note}</dd>}
                  </div>
                ))}
              </dl>
            </Panel>
          </div>

          <Section title="Üzerinde çalışılacaklar">
            {findings.length > 0 ? (
              <FindingList findings={findings} />
            ) : (
              <p className="text-ink-2">
                {metrics.matches < ENOUGH_MATCHES
                  ? `${metrics.matches} maç, şans ile gerçek bir sorunu ayırmaya yetmiyor.`
                  : "Ortalamadan geride olduğu kanıtlanmış bir alan yok."}
              </p>
            )}
          </Section>

          <Section title="Maçları">
            <TableFrame label={`${player.name}, maçlar`}>
              <table className={t.table}>
                <thead className={t.head}>
                  <tr>
                    <th className={t.corner}>Maç</th>
                    <th className={t.th}>Skor</th>
                    <th className={t.th}>Ajan</th>
                    <th className={t.th}>K / D / A</th>
                    <th className={t.th}>ACS</th>
                    <th className={t.th}>ADR</th>
                    <th className={t.th}>KAST</th>
                    <th className={t.th}>İlk kill / ölüm</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(({ match: m, stats: s }) => (
                    <tr key={m.id} className={t.row}>
                      <th scope="row" className={t.rowHead}>
                        <Link href={`/matches/${encodeURIComponent(m.id)}`} className="font-semibold underline-offset-4 hover:underline">
                          {m.map}
                        </Link>
                        <span className="block text-sm font-normal text-ink-2">
                          {m.opponent}, {formatShortDate(m.date)}
                        </span>
                      </th>
                      <td className={t.td}>
                        <Result match={m} />
                      </td>
                      <td className={`${t.td} text-ink-2`}>{s.agent ?? DASH}</td>
                      <td className={t.td}>
                        {s.kills} / {s.deaths} / {s.assists}
                      </td>
                      <td className={t.td}>{num(s.acs ?? null)}</td>
                      <td className={t.td}>{num(s.adr ?? null)}</td>
                      <td className={t.td}>{points(s.kastPct ?? null)}</td>
                      <td className={t.td}>
                        {s.firstKills ?? DASH} / {s.firstDeaths ?? DASH}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableFrame>
          </Section>
        </>
      )}
    </>
  );
}
