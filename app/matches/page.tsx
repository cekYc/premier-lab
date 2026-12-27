import { MessageSquareText, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SeasonFilter } from "@/components/analysis/season-filter";
import { DeleteMatchButton, ReorderButtons } from "@/components/matches/match-actions";
import { Result } from "@/components/matches/result";
import { SyncButton } from "@/components/matches/sync-button";
import { NoTeam } from "@/components/team/no-team";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/layout";
import { isDemoTeam } from "@/lib/demo/demo";
import { MATCH_TYPE_LABEL } from "@/lib/domain/labels";
import { filterBySeason, listSeasons } from "@/lib/domain/seasons";
import { formatDate, localDay } from "@/lib/domain/time";
import { hasRounds, type Match } from "@/lib/domain/types";
import { activeTeam } from "@/lib/server/active-team";
import { readSettings } from "@/lib/server/settings";
import { listMatches } from "@/lib/server/store";

export const metadata: Metadata = { title: "Maçlar" };

function groupByDay(matches: readonly Match[]): { day: string; matches: Match[] }[] {
  const groups: { day: string; matches: Match[] }[] = [];
  for (const m of matches) {
    const day = localDay(m.date);
    const last = groups.at(-1);
    if (last?.day === day) last.matches.push(m);
    else groups.push({ day, matches: [m] });
  }
  return groups;
}

export default async function MatchesPage({ searchParams }: PageProps<"/matches">) {
  const team = await activeTeam();
  if (!team) return <NoTeam />;
  const { season } = await searchParams;
  const selected = typeof season === "string" ? season : undefined;
  const all = listMatches(team.id);
  const matches = filterBySeason(all, selected);

  return (
    <>
      <PageHeader
        title="Maçlar"
        description={all.length > 0 ? `${team.name}, ${matches.length} maç` : undefined}
        actions={
          <>
            {!isDemoTeam(team.id) && <SyncButton teamId={team.id} ready={Boolean(readSettings().apiKey)} />}
            <ButtonLink href="/matches/new" variant="primary">
              <Plus aria-hidden className="size-4" />
              Maç ekle
            </ButtonLink>
          </>
        }
      >
        <SeasonFilter seasons={listSeasons(all)} current={selected} path="/matches" />
      </PageHeader>

      {matches.length === 0 ? (
        all.length > 0 ? (
          <EmptyState title="Bu sezonda maç yok" actions={<ButtonLink href="/matches">Tüm sezonlar</ButtonLink>}>
            <p>Kayıtlı maçlarınız başka sezonlarda.</p>
          </EmptyState>
        ) : (
          <EmptyState title="Henüz maç yok">
            <p>Otomatik güncelleyin ya da maç sonu ekranından elle ekleyin.</p>
          </EmptyState>
        )
      ) : (
        <div className="space-y-7">
          {groupByDay(matches).map((g) => (
            <section key={g.day} aria-label={formatDate(g.matches[0].date)}>
              <h2 className="mb-2 text-[0.9375rem] font-semibold text-ink-2">{formatDate(g.matches[0].date)}</h2>
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                {g.matches.map((m, i) => (
                  <li key={m.id} className="relative flex items-center gap-3 px-4 py-3 hover:bg-sunken sm:gap-5 sm:px-5">
                    <span className="w-20 shrink-0 sm:w-24">
                      <Result match={m} />
                    </span>
                    <span className="min-w-0 flex-1">
                      {/* Bağlantı bütün satırı kaplar; düğmeler üstünde kalır */}
                      <Link href={`/matches/${encodeURIComponent(m.id)}`} className="font-semibold after:absolute after:inset-0">
                        {m.map}
                      </Link>
                      <span className="block truncate text-sm text-ink-2">
                        {m.opponent}
                        {m.matchType !== "premier" && ` · ${MATCH_TYPE_LABEL[m.matchType]}`}
                        {!hasRounds(m) &&
                          (m.roundSummary || m.playerStats.length > 0 ? " · elle girildi" : " · yalnızca skor")}
                      </span>
                    </span>
                    {(m.vodNotes?.length ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-sm text-ink-2 max-sm:hidden">
                        <MessageSquareText aria-hidden className="size-4" />
                        {m.vodNotes!.length} not
                      </span>
                    )}
                    <span className="relative z-10 flex items-center">
                      {g.matches.length > 1 && (
                        <ReorderButtons id={m.id} name={`${m.map}, ${m.opponent}`} canMoveLater={i > 0} canMoveEarlier={i < g.matches.length - 1} />
                      )}
                      <DeleteMatchButton
                        id={m.id}
                        name={`${m.map}, ${m.opponent}`}
                        downloaded={m.source === "henrikdev"}
                        iconOnly
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
