import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteMatchButton } from "@/components/matches/match-actions";
import { Result } from "@/components/matches/result";
import { RoundStrip } from "@/components/matches/round-strip";
import { VodPanel } from "@/components/matches/vod-panel";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader, Panel, Section, TableFrame, tableClass as t } from "@/components/ui/layout";
import { Term } from "@/components/ui/tip";
import { DASH, num, points } from "@/lib/analysis/format";
import { MATCH_TYPE_LABEL } from "@/lib/domain/labels";
import { playerName } from "@/lib/domain/players";
import { formatDate } from "@/lib/domain/time";
import { getMatch, getTeam, isEditable } from "@/lib/server/store";

export async function generateMetadata({ params }: PageProps<"/matches/[id]">): Promise<Metadata> {
  const match = getMatch(decodeURIComponent((await params).id));
  return { title: match ? `${match.map}, ${match.opponent}` : "Maç" };
}

export default async function MatchPage({ params }: PageProps<"/matches/[id]">) {
  const match = getMatch(decodeURIComponent((await params).id));
  if (!match) notFound();
  const team = getTeam(match.teamId);
  if (!team) notFound();
  const opponent = team.kind === "opponent";
  const nameOf = (id: string) => playerName(team, id);
  const back = opponent
    ? { href: `/opponents/${team.id}`, label: team.name }
    : { href: "/matches", label: "Maçlar" };

  return (
    <>
      <PageHeader
        back={back}
        title={match.map}
        description={
          <>
            {opponent ? `${team.name} - ${match.opponent}` : match.opponent}, {formatDate(match.date)},{" "}
            {MATCH_TYPE_LABEL[match.matchType]}
            {opponent && ". Skor ve rakamlar rakibin gözünden."}
          </>
        }
        actions={
          <>
            {isEditable(match) && (
              <ButtonLink href={`/matches/${encodeURIComponent(match.id)}/edit`}>
                <Pencil aria-hidden className="size-4" />
                Düzenle
              </ButtonLink>
            )}
            <DeleteMatchButton
              id={match.id}
              name={`${match.map}, ${match.opponent}`}
              downloaded={match.source === "henrikdev"}
              redirectTo={back.href}
            />
          </>
        }
      >
        <div className="mt-4">
          <Result match={match} large />
        </div>
      </PageHeader>

      {match.rounds && match.rounds.length > 0 && (
        <Panel>
          <RoundStrip rounds={match.rounds} nameOf={nameOf} />
          <p className="mt-4 text-sm text-ink-2">
            Bomba işareti spike kurulan roundları gösterir. Ayrıntı için roundun üzerine gelin ya da dokunun.
          </p>
        </Panel>
      )}

      {match.playerStats.length > 0 && (
        <Section title="Oyuncular">
          <TableFrame label="Oyuncu istatistikleri">
            <table className={t.table}>
              <thead className={t.head}>
                <tr>
                  <th className={t.corner}>Oyuncu</th>
                  <th className={t.th}>Ajan</th>
                  <th className={t.th}>K / D / A</th>
                  <th className={t.th}>
                    <Term help="Average Combat Score: hasar, kill ve asistin round başına toplam puanı.">
                      ACS
                    </Term>
                  </th>
                  <th className={t.th}>
                    <Term help="Round başına rakibe verilen ortalama hasar.">
                      ADR
                    </Term>
                  </th>
                  <th className={t.th}>
                    <Term help="İsabetli atışların kaçı kafaya.">
                      HS
                    </Term>
                  </th>
                  <th className={t.th}>
                    <Term help="Kill, asist, hayatta kalma ya da takastan en az birinin olduğu roundlar.">
                      KAST
                    </Term>
                  </th>
                  <th className={t.th}>
                    <Term help="Roundun ilk kill'i ve ilk ölümü.">
                      İlk kill / ölüm
                    </Term>
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...match.playerStats]
                  .sort((a, b) => (b.acs ?? 0) - (a.acs ?? 0))
                  .map((ps) => (
                    <tr key={ps.playerId} className={t.row}>
                      <th scope="row" className={`${t.rowHead} font-semibold`}>
                        {!opponent && team.players.some((p) => p.id === ps.playerId) ? (
                          <Link href={`/players/${ps.playerId}`} className="underline-offset-4 hover:underline">
                            {nameOf(ps.playerId)}
                          </Link>
                        ) : (
                          nameOf(ps.playerId)
                        )}
                      </th>
                      <td className={`${t.td} text-ink-2`}>{ps.agent ?? DASH}</td>
                      <td className={t.td}>
                        {ps.kills} / {ps.deaths} / {ps.assists}
                      </td>
                      <td className={t.td}>{num(ps.acs ?? null)}</td>
                      <td className={t.td}>{num(ps.adr ?? null)}</td>
                      <td className={t.td}>{points(ps.hsPct ?? null)}</td>
                      <td className={t.td}>{points(ps.kastPct ?? null)}</td>
                      <td className={t.td}>
                        {ps.firstKills ?? DASH} / {ps.firstDeaths ?? DASH}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </TableFrame>
        </Section>
      )}

      {match.notes && (
        <Section title="Maç notu">
          <p className="max-w-[68ch] whitespace-pre-wrap">{match.notes}</p>
        </Section>
      )}

      <Section
        title="VOD notları"
        description="Maçı izlerken anları etiketleyin. Bir bulgu üzerinde çalışırken aynı etiketi süzüp arka arkaya izleyin."
      >
        <VodPanel matchId={match.id} vodUrl={match.vodUrl} notes={match.vodNotes ?? []} />
      </Section>
    </>
  );
}
