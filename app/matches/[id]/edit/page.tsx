import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MatchForm } from "@/components/matches/match-form";
import { PageHeader } from "@/components/ui/layout";
import { listSeasons } from "@/lib/domain/seasons";
import { localDay } from "@/lib/domain/time";
import { readSettings } from "@/lib/server/settings";
import { getMatch, getTeam, isEditable, listMatches } from "@/lib/server/store";

export const metadata: Metadata = { title: "Maçı düzenle" };

export default async function EditMatchPage({ params }: PageProps<"/matches/[id]/edit">) {
  const match = getMatch(decodeURIComponent((await params).id));
  const team = match && getTeam(match.teamId);
  if (!match || !team) notFound();
  const doneHref = `/matches/${encodeURIComponent(match.id)}`;
  if (!isEditable(match)) redirect(doneHref);

  return (
    <>
      <PageHeader back={{ href: doneHref, label: `${match.map}, ${match.opponent}` }} title="Maçı düzenle" />
      <MatchForm
        key={match.id}
        teamId={team.id}
        players={team.players}
        today={localDay(match.date)}
        mapPool={readSettings().mapPool}
        seasons={listSeasons(listMatches(team.id))}
        match={match}
        doneHref={doneHref}
      />
    </>
  );
}
