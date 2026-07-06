import DataPanel from "@/components/data-panel";
import SyncPanel from "@/components/sync-panel";
import TeamForm from "@/components/team-form";
import TeamSwitcher from "@/components/team-switcher";
import { activeTeam } from "@/lib/active-team";
import { listOwnTeams } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const team = await activeTeam();
  const ownTeams = listOwnTeams();

  return (
    <div>
      <h1 className="text-2xl font-bold">Takım</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Senkron kuruluysa takım kaydı, kadro, ajan havuzları ve yeni oyuncular (yedek
        dahil) maç verisinden <span className="text-foreground">otomatik yönetilir</span> —
        elle doldurmanız gereken tek şey <span className="text-foreground">roller</span>.
        Rol seçimi analizde kullanılır: duelist, initiator, controller ve sentinel farklı
        beklentilerle değerlendirilir, aynı kefeye konmaz. (Ajanlardan tahmin edilir ama
        siz doğrulayın.)
      </p>

      {ownTeams.length > 1 || (ownTeams.length === 1 && team) ? (
        <div className="mt-4">
          <TeamSwitcher
            teams={ownTeams.map((t) => ({ id: t.id, name: t.name, tag: t.tag }))}
            activeId={team?.id ?? null}
          />
          <p className="mt-1.5 text-xs text-muted">
            Rapor, maçlar, dizilim — tüm sayfalar aktif takımı gösterir. Aşağıdaki form
            aktif takımı düzenler.
          </p>
        </div>
      ) : null}

      <div className="mt-5">
        <SyncPanel
          key={team?.id ?? "none"}
          team={
            team
              ? {
                  id: team.id,
                  name: team.name,
                  premierName: team.premierName,
                  premierTag: team.premierTag,
                }
              : null
          }
        />
      </div>

      <div className="mt-5">
        <TeamForm key={team?.id ?? "new"} initial={team} />
      </div>

      <div className="mt-8">
        <DataPanel />
      </div>
    </div>
  );
}
