import Link from "next/link";
import { notFound } from "next/navigation";
import { RoundTypeBars } from "@/components/charts";
import DeleteMatchButton from "@/components/delete-match-button";
import DeleteOpponentButton from "@/components/delete-opponent-button";
import FindingCard from "@/components/finding-card";
import MapPoolTable from "@/components/map-pool-table";
import SeasonFilter from "@/components/season-filter";
import { Card, Section, StatBox } from "@/components/ui";
import { computeTeamMetrics, pct } from "@/lib/analysis/metrics";
import { buildVeto, exploitTips } from "@/lib/analysis/scouting";
import { activeTeam } from "@/lib/active-team";
import { filterBySeason, listSeasons } from "@/lib/seasons";
import { getTeam, listMatches } from "@/lib/store";

export const dynamic = "force-dynamic";

const VERDICT_CLS = {
  PICK: "bg-ok/15 text-ok border-ok/40",
  BAN: "bg-accent/15 text-accent border-accent/40",
  "NÖTR": "bg-surface text-muted border-line",
} as const;

export default async function ScoutingReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ season?: string }>;
}) {
  const { id } = await params;
  const { season } = await searchParams;
  const opponent = getTeam(id);
  if (!opponent || opponent.kind !== "opponent") notFound();

  const theirAllMatches = listMatches(opponent.id);
  const seasons = listSeasons(theirAllMatches);
  const theirMatches = filterBySeason(theirAllMatches, season);
  const them = computeTeamMetrics(theirMatches);
  const tips = exploitTips(them);

  // Veto aynı sezon üzerinden karşılaştırılır — harita havuzları sezonla değişir
  const ownTeam = await activeTeam();
  const ourMatches = ownTeam ? filterBySeason(listMatches(ownTeam.id), season) : [];
  const us = ourMatches.length > 0 ? computeTeamMetrics(ourMatches) : null;
  const veto = us && theirMatches.length > 0 ? buildVeto(us, them) : null;

  return (
    <div>
      <Link href="/scouting" className="text-sm text-muted hover:text-foreground">
        ← Scouting listesine dön
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{opponent.name}</h1>
        {opponent.tag && <span className="font-mono text-sm text-muted">#{opponent.tag}</span>}
        <span className="rounded bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">
          RAKİP RAPORU
        </span>
        <div className="ml-auto flex items-center gap-3">
          <Link
            href={`/matches/new?team=${opponent.id}`}
            className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90"
          >
            Maç ekle
          </Link>
          <DeleteOpponentButton id={opponent.id} name={opponent.name} />
        </div>
      </div>

      {seasons.length > 0 && (
        <div className="mt-4">
          <SeasonFilter seasons={seasons} current={season} basePath={`/scouting/${id}`} />
        </div>
      )}

      {theirMatches.length === 0 ? (
        <p className="mt-8 text-muted">
          {season
            ? "Bu sezonda kayıtlı maçları yok — başka sezon seçin veya tekrar senkronize edin."
            : (
              <>
                Bu rakip için henüz maç verisi yok. VOD veya Premier maç geçmişinden{" "}
                <Link href={`/matches/new?team=${opponent.id}`} className="text-accent underline">
                  maç girin
                </Link>{" "}
                — 3-4 maç bile net sinyal verir.
              </>
            )}
        </p>
      ) : (
        <>
          {/* Özet */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatBox label="Maç" value={`${them.wins}W-${them.losses}L`} />
            <StatBox label="Round WR" value={pct(them.roundWR.value)} sub={`${them.roundWR.num}/${them.roundWR.den}`} />
            <StatBox label="Attack WR" value={pct(them.attackWR.value)} sub={`${them.attackWR.num}/${them.attackWR.den}`} />
            <StatBox label="Defense WR" value={pct(them.defenseWR.value)} sub={`${them.defenseWR.num}/${them.defenseWR.den}`} />
            <StatBox label="Pistol WR" value={pct(them.pistolWR.value)} sub={`${them.pistolWR.num}/${them.pistolWR.den}`} />
            <StatBox label="Retake" value={pct(them.retakeWR.value)} sub={them.retakeWR.den > 0 ? `${them.retakeWR.num}/${them.retakeWR.den}` : "veri yok"} />
          </div>

          {/* Veto önerisi */}
          <Section
            title="Veto Önerisi"
            sub={
              us
                ? `Sizin son ${us.games} maçınız ile karşılaştırıldı — pick'ler avantajınıza, ban'lar onların gücüne göre.`
                : "Kendi takımınızın maç verisi olmadığı için veto karşılaştırması yapılamıyor."
            }
          >
            {veto ? (
              <div className="grid gap-2">
                {veto.map((v) => (
                  <div
                    key={v.map}
                    className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card px-4 py-3"
                  >
                    <span
                      className={`w-14 rounded border px-1.5 py-0.5 text-center font-mono text-xs font-bold ${VERDICT_CLS[v.verdict]}`}
                    >
                      {v.verdict}
                    </span>
                    <span className="w-20 font-semibold">{v.map}</span>
                    <span className="flex-1 text-sm leading-relaxed text-muted">{v.reason}</span>
                    <span className="text-[11px] text-muted">güven: {v.confidence}</span>
                  </div>
                ))}
              </div>
            ) : (
              <Card>
                <p className="text-sm text-muted">
                  Veto önerisi için iki tarafın da maç verisi gerekli.
                </p>
              </Card>
            )}
          </Section>

          {/* Oyun planı */}
          <Section
            title="Oyun Planı — Böyle Yenersiniz"
            sub="Rakibin verideki zayıflıkları, sizin aksiyonunuza çevrildi. Önem = fırsatın büyüklüğü."
          >
            {tips.length === 0 ? (
              <Card>
                <p className="text-sm text-muted">
                  Eşikleri aşan belirgin bir zayıflık görünmüyor — ya veri az (maç ekleyin)
                  ya da dengeli bir rakip. Veto ve taraf seçimini önceliklendirin.
                </p>
              </Card>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {tips.map((f, i) => (
                  <FindingCard key={f.id} f={f} rank={i + 1} />
                ))}
              </div>
            )}
          </Section>

          {/* Harita havuzu + round tipleri */}
          <Section title="Harita Havuzu (rakip)" sub="Okunabilirlik = savunmanızı nereye stack'leyeceğiniz.">
            <MapPoolTable maps={them.maps} />
          </Section>

          <div className="mt-8 grid gap-3 lg:grid-cols-2">
            <Card title="Round tipi kazanma oranları (rakip)">
              <RoundTypeBars
                data={[
                  { name: "Pistol", wr: them.pistolWR.value !== null ? them.pistolWR.value * 100 : null, sample: `${them.pistolWR.num}/${them.pistolWR.den}` },
                  { name: "Eco", wr: them.buyWR.eco.value !== null ? them.buyWR.eco.value * 100 : null, sample: `${them.buyWR.eco.num}/${them.buyWR.eco.den}` },
                  { name: "Force", wr: them.buyWR.force.value !== null ? them.buyWR.force.value * 100 : null, sample: `${them.buyWR.force.num}/${them.buyWR.force.den}` },
                  { name: "Full-buy", wr: them.buyWR.full.value !== null ? them.buyWR.full.value * 100 : null, sample: `${them.buyWR.full.num}/${them.buyWR.full.den}` },
                  { name: "Post-plant", wr: them.postPlantWR.value !== null ? them.postPlantWR.value * 100 : null, sample: `${them.postPlantWR.num}/${them.postPlantWR.den}` },
                  { name: "Retake", wr: them.retakeWR.value !== null ? them.retakeWR.value * 100 : null, sample: `${them.retakeWR.num}/${them.retakeWR.den}` },
                ]}
              />
            </Card>
            <Card title="Kayıtlı maçları">
              <div className="divide-y divide-line">
                {theirMatches.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-20 text-xs text-muted">
                      {new Date(m.date).toLocaleDateString("tr-TR")}
                    </span>
                    <Link
                      href={`/matches/${m.id}`}
                      className="w-16 font-semibold underline-offset-2 hover:text-accent hover:underline"
                    >
                      {m.map}
                    </Link>
                    <span className="flex-1 truncate text-muted">vs {m.opponent}</span>
                    <span className={`font-mono font-bold ${m.result === "win" ? "text-warn" : "text-ok"}`}>
                      {m.roundsWon}-{m.roundsLost}
                    </span>
                    <DeleteMatchButton id={m.id} />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-muted">
                Not: skorlar rakibin gözünden — kazandıkları maç sizin için kötü haber, o yüzden turuncu.
              </p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
