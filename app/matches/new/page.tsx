import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MatchForm } from "@/components/matches/match-form";
import { NoTeam } from "@/components/team/no-team";
import { PageHeader } from "@/components/ui/layout";
import { Notice } from "@/components/ui/notice";
import { listSeasons } from "@/lib/domain/seasons";
import { localDay } from "@/lib/domain/time";
import { activeTeam } from "@/lib/server/active-team";
import { readSettings } from "@/lib/server/settings";
import { getTeam, listMatches } from "@/lib/server/store";

export const metadata: Metadata = { title: "Maç ekle" };

export default async function NewMatchPage({ searchParams }: PageProps<"/matches/new">) {
  const { team: teamId } = await searchParams;
  const team = typeof teamId === "string" ? getTeam(teamId) : await activeTeam();
  if (typeof teamId === "string" && !team) notFound();
  if (!team) return <NoTeam />;
  const opponent = team.kind === "opponent";
  const doneHref = opponent ? `/opponents/${team.id}` : "/matches";

  return (
    <>
      <PageHeader
        back={{ href: doneHref, label: opponent ? team.name : "Maçlar" }}
        title={opponent ? `${team.name} için maç ekle` : "Maç ekle"}
        description={
          opponent
            ? "Bu maçı rakibin gözünden girin: kazanılan round, onların kazandığıdır."
            : "Skor yeterli. Ayrıntı girdikçe öneriler isabet kazanır."
        }
      />
      {!opponent && team.players.length === 0 && (
        <Notice kind="info" className="mb-5">
          Kadroda oyuncu yok. Oyuncu istatistiği girmek için önce Takım sayfasından kadroyu ekleyin.
        </Notice>
      )}
      <MatchForm
        key={team.id}
        teamId={team.id}
        players={team.players}
        today={localDay(new Date().toISOString())}
        mapPool={readSettings().mapPool}
        seasons={listSeasons(listMatches(team.id))}
        doneHref={doneHref}
      />
    </>
  );
}
