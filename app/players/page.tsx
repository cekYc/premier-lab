import type { Metadata } from "next";
import Link from "next/link";
import { SeasonFilter } from "@/components/analysis/season-filter";
import { Meter } from "@/components/charts/meter";
import { NoTeam } from "@/components/team/no-team";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader, TableFrame, tableClass as t } from "@/components/ui/layout";
import { Term } from "@/components/ui/tip";
import { num, points } from "@/lib/analysis/format";
import { computePlayerMetrics } from "@/lib/analysis/player-metrics";
import { ROLE_LABEL } from "@/lib/domain/labels";
import { filterBySeason, listSeasons } from "@/lib/domain/seasons";
import { activeTeam } from "@/lib/server/active-team";
import { listMatches } from "@/lib/server/store";

export const metadata: Metadata = { title: "Oyuncular" };

export default async function PlayersPage({ searchParams }: PageProps<"/players">) {
  const team = await activeTeam();
  if (!team) return <NoTeam />;
  const { season } = await searchParams;
  const selected = typeof season === "string" ? season : undefined;
  const all = listMatches(team.id);
  const players = computePlayerMetrics(team, filterBySeason(all, selected));
  const played = players.filter((p) => p.matches > 0).sort((a, b) => (b.acs.value ?? 0) - (a.acs.value ?? 0));
  const waiting = players.filter((p) => p.matches === 0);
  const query = selected ? `?season=${encodeURIComponent(selected)}` : "";

  return (
    <>
      <PageHeader
        title="Oyuncular"
        description="Nişan ve karar puanlarında 50, rolünün ortalamasıdır. Düşük kalan taraf, antrenmanın ağırlık vermesi gereken yerdir."
        actions={<ButtonLink href="/lineup">Dizilim önerisi</ButtonLink>}
      >
        <SeasonFilter seasons={listSeasons(all)} current={selected} path="/players" />
      </PageHeader>

      {played.length === 0 ? (
        <EmptyState title="Oyuncu istatistiği yok">
          <p>Maçlara oyuncu istatistikleri eklendiğinde burada karşılaştırabilirsiniz.</p>
        </EmptyState>
      ) : (
        <TableFrame label="Oyuncular">
          <table className={t.table}>
            <thead className={t.head}>
              <tr>
                <th className={t.corner}>Oyuncu</th>
                <th className={`${t.th} min-w-40`}>
                  <Term help="Kafa vuruşu, hasar ve çoklu kill'lerden 0-100 puan.">
                    Nişan
                  </Term>
                </th>
                <th className={`${t.th} min-w-40`}>
                  <Term help="KAST, erken ölmeme ve takas edilebilirlikten 0-100 puan.">
                    Karar
                  </Term>
                </th>
                <th className={t.th}>ACS</th>
                <th className={t.th}>K/D</th>
                <th className={t.th}>ADR</th>
                <th className={t.th}>KAST</th>
                <th className={t.th}>
                  <Term help="Roundun ilk kill'i ve ilk ölümü, toplam.">
                    İlk kill / ölüm
                  </Term>
                </th>
                <th className={t.th}>Maç</th>
              </tr>
            </thead>
            <tbody>
              {played.map((p) => (
                <tr key={p.player.id} className={t.row}>
                  <th scope="row" className={t.rowHead}>
                    <Link href={`/players/${p.player.id}${query}`} className="font-semibold underline-offset-4 hover:underline">
                      {p.player.name}
                    </Link>
                    <span className="block text-sm font-normal text-ink-2">{ROLE_LABEL[p.player.role]}</span>
                  </th>
                  <td className={t.td}>
                    <Meter value={p.aim} label={`${p.player.name}, nişan`} />
                  </td>
                  <td className={t.td}>
                    <Meter value={p.decisions} label={`${p.player.name}, karar`} />
                  </td>
                  <td className={t.td}>{num(p.acs.value)}</td>
                  <td className={t.td}>{num(p.kd, 2)}</td>
                  <td className={t.td}>{num(p.adr.value)}</td>
                  <td className={t.td}>{points(p.kast.value)}</td>
                  <td className={t.td}>
                    {p.firstKill.matches > 0 ? `${p.firstKill.num} / ${p.firstDeath.num}` : num(null)}
                  </td>
                  <td className={t.td}>{p.matches}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      )}
      {waiting.length > 0 && played.length > 0 && (
        <p className="mt-4 text-sm text-ink-2">
          İstatistiği olmayanlar: {waiting.map((p) => p.player.name).join(", ")}
        </p>
      )}
    </>
  );
}
