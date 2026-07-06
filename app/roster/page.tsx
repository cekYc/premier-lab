import Link from "next/link";
import { Card, Section } from "@/components/ui";
import { computePlayerMetrics } from "@/lib/analysis/metrics";
import {
  computePlayerFits,
  optimizeLineup,
  ROLE_TR,
  SLOT_ROLES,
} from "@/lib/analysis/roster";
import { activeTeam } from "@/lib/active-team";
import { listMatches } from "@/lib/store";

export const dynamic = "force-dynamic";

function fitCls(fit: number | null): string {
  if (fit === null) return "text-muted";
  if (fit >= 70) return "text-ok";
  if (fit >= 55) return "text-warn";
  return "text-accent";
}

export default async function RosterPage() {
  const team = await activeTeam();
  if (!team) {
    return (
      <p className="mt-16 text-center text-muted">
        Önce <Link href="/team" className="text-accent underline">takım oluşturun</Link>.
      </p>
    );
  }

  const matches = listMatches(team.id);
  const pms = computePlayerMetrics(team, matches);
  const playerFits = computePlayerFits(pms);
  const lineup = optimizeLineup(playerFits);
  const excluded = pms.filter((pm) => pm.games < 2);

  return (
    <div>
      <h1 className="text-2xl font-bold">Dizilim Önerisi</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Her oyuncunun metrik profili rol beklentileriyle karşılaştırılır (rol-uyum
        puanı, 0-100) ve takım toplamını maksimize eden 5&apos;li dizilim hesaplanır.
        Bu bir öneri motorudur — rol değişikliği aynı zamanda sosyal bir karar;
        veriyi konuşmanın başlangıcı yapın, sonucu değil.
      </p>

      {playerFits.length === 0 ? (
        <p className="mt-8 text-muted">
          Rol analizi için oyuncu başına en az 2 maç verisi gerekli.{" "}
          <Link href="/matches/new" className="text-accent underline">Maç ekleyin</Link>.
        </p>
      ) : (
        <>
          {/* Önerilen dizilim */}
          <Section
            title="Önerilen Dizilim"
            sub="Slotlar: duelist · initiator · controller · sentinel · flex — takım toplamı maksimize edilir."
          >
            {!lineup ? (
              <Card>
                <p className="text-sm text-muted">
                  Dizilim optimizasyonu için en az 2 maç verisi olan 5 oyuncu gerekli
                  (şu an {playerFits.length}).
                </p>
              </Card>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card px-4 py-3 text-sm">
                  <span>
                    Önerilen toplam: <span className="font-mono font-bold">{Math.round(lineup.totalScore)}</span>
                  </span>
                  {lineup.currentScore !== null && (
                    <>
                      <span className="text-muted">
                        Mevcut roller: <span className="font-mono">{Math.round(lineup.currentScore)}</span>
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          lineup.totalScore - lineup.currentScore >= 5 ? "text-ok" : "text-muted"
                        }`}
                      >
                        {lineup.totalScore - lineup.currentScore >= 0 ? "+" : ""}
                        {Math.round(lineup.totalScore) - Math.round(lineup.currentScore)} puan
                      </span>
                    </>
                  )}
                  <span className="ml-auto text-xs text-muted">
                    {lineup.changes === 0
                      ? "Mevcut roller zaten optimal"
                      : `${lineup.changes} rol değişikliği öneriliyor`}
                  </span>
                </div>
                <div className="grid gap-3 lg:grid-cols-2">
                  {lineup.assignments.map((a) => {
                    const changed = a.slot !== a.currentRole;
                    return (
                      <div
                        key={a.playerId}
                        className={`rounded-lg border bg-card p-4 ${
                          changed ? "border-warn/60" : "border-line"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-surface px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-wider">
                            {ROLE_TR[a.slot]}
                          </span>
                          <Link
                            href={`/players/${a.playerId}`}
                            className="font-semibold underline-offset-2 hover:text-accent hover:underline"
                          >
                            {a.playerName}
                          </Link>
                          {changed && (
                            <span className="rounded bg-warn/15 px-1.5 py-0.5 text-[11px] font-semibold text-warn">
                              ROL DEĞİŞİKLİĞİ ({ROLE_TR[a.currentRole]} →)
                            </span>
                          )}
                          <span className={`ml-auto font-mono text-lg font-bold ${fitCls(a.fit)}`}>
                            {a.fit !== null ? Math.round(a.fit) : "—"}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-muted">{a.reasoning}</p>
                        {a.agentWarning && (
                          <p className="mt-2 rounded bg-warn/10 px-2 py-1 text-xs text-warn">
                            ⚠ Ajan havuzunda {ROLE_TR[a.slot]} ajanı görünmüyor — önce ajan
                            çalışması gerekir.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Section>

          {/* Uyum matrisi */}
          <Section
            title="Rol-Uyum Matrisi"
            sub="• = mevcut rol, ★ = oyuncunun en yüksek uyumu. Puanlar rol beklentilerine göre ağırlıklandırılmış (0-100)."
          >
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-3 py-2">Oyuncu</th>
                    {SLOT_ROLES.map((r) => (
                      <th key={r} className="px-3 py-2">{ROLE_TR[r]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {playerFits.map((pf) => (
                    <tr key={pf.pm.player.id} className="bg-card">
                      <td className="px-3 py-2">
                        <Link
                          href={`/players/${pf.pm.player.id}`}
                          className="font-semibold underline-offset-2 hover:text-accent hover:underline"
                        >
                          {pf.pm.player.name}
                        </Link>
                        <span className="ml-2 text-xs text-muted">({pf.pm.games} maç)</span>
                      </td>
                      {SLOT_ROLES.map((r) => {
                        const rf = pf.fits[r];
                        const isCurrent = pf.pm.player.role === r;
                        const isBest = pf.bestRole === r;
                        return (
                          <td key={r} className="px-3 py-2">
                            <span className={`font-mono font-bold ${fitCls(rf.fit)}`}>
                              {rf.fit !== null ? Math.round(rf.fit) : "—"}
                            </span>
                            {isCurrent && <span className="ml-1 text-muted" title="Mevcut rol">•</span>}
                            {isBest && <span className="ml-1 text-warn" title="En yüksek uyum">★</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {excluded.length > 0 && (
              <p className="mt-2 text-xs text-muted">
                Veri yetersizliğinden hariç tutulanlar (&lt;2 maç):{" "}
                {excluded.map((pm) => pm.player.name).join(", ")}
              </p>
            )}
            <p className="mt-2 max-w-2xl text-xs text-muted">
              Not: Uyum puanı mevcut istatistiklerden türetilir — bir oyuncu hiç duelist
              oynamadıysa duelist puanı &quot;bu profil entry&apos;ye uyar mı&quot; tahminidir, kanıt değil.
              Rol denemesini önce scrimde yapın.
            </p>
          </Section>
        </>
      )}
    </div>
  );
}
