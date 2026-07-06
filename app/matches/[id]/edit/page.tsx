import Link from "next/link";
import { notFound } from "next/navigation";
import MatchForm from "@/components/match-form";
import { getMatch, getTeam } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function EditMatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const match = getMatch(id);
  if (!match) notFound();
  const team = getTeam(match.teamId);
  if (!team) notFound();

  if (match.rounds && match.rounds.length > 0) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <p className="text-muted">
          Bu maç round detaylı — özet formuyla düzenlenemez (metrikler round
          kayıtlarından hesaplanır).{" "}
          <Link href={`/matches/${match.id}`} className="text-accent underline">
            Maç detayına dön
          </Link>
        </p>
      </div>
    );
  }

  const isOpponent = team.kind === "opponent";

  return (
    <div>
      <Link href={`/matches/${match.id}`} className="text-sm text-muted hover:text-foreground">
        ← Maç detayına dön
      </Link>
      <h1 className="mt-2 text-2xl font-bold">
        Maçı düzenle: {match.map} vs {match.opponent}
      </h1>
      <p className="mt-1 text-sm text-muted">
        Tüm alanlar mevcut değerlerle dolu — yalnızca düzeltmek istediğinizi değiştirin.
        VOD linki ve notları korunur.
      </p>
      <div className="mt-5">
        <MatchForm
          players={team.players}
          teamId={isOpponent ? team.id : undefined}
          matchId={match.id}
          initial={match}
          redirectTo={`/matches/${match.id}`}
        />
      </div>
    </div>
  );
}
