import Link from "next/link";
import MatchForm from "@/components/match-form";
import { activeTeam } from "@/lib/active-team";
import { getTeam } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function NewMatchPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string }>;
}) {
  const { team: teamParam } = await searchParams;
  const team = teamParam ? getTeam(teamParam) : await activeTeam();
  const isOpponent = team?.kind === "opponent";

  if (!team || (!isOpponent && team.players.length === 0)) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <p className="text-muted">
          Maç girmek için önce kadro gerekli.{" "}
          <Link href="/team" className="text-accent underline">
            Takım sayfasından
          </Link>{" "}
          takımınızı ve oyuncularınızı tanımlayın.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">
        {isOpponent ? `${team.name} için maç girişi` : "Manuel maç girişi"}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {isOpponent
          ? "Scouting verisi: bu maçı RAKİBİN gözünden girin (kazanılan round = onların kazandığı). VOD veya Premier maç geçmişi yeterli."
          : "Maç sonu ekranı + hafıza/VOD yeterli. Yalnızca bildiklerinizi doldurun — boş alanlar analizde \"veri yok\" olarak işlenir, metrikleri bozmaz."}
      </p>
      <div className="mt-5">
        <MatchForm
          players={team.players}
          teamId={isOpponent ? team.id : undefined}
          redirectTo={isOpponent ? `/scouting/${team.id}` : "/"}
        />
      </div>
    </div>
  );
}
