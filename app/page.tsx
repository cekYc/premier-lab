import Link from "next/link";
import { FormChart, MiniBar, RoundTypeBars } from "@/components/charts";
import FindingCard from "@/components/finding-card";
import MapPoolTable from "@/components/map-pool-table";
import SeedButton from "@/components/seed-button";
import { Card, Section, StatBox, toneOf } from "@/components/ui";
import {
  computePlayerMetrics,
  computeTeamMetrics,
  num,
  pct,
} from "@/lib/analysis/metrics";
import SeasonFilter from "@/components/season-filter";
import { diagnosePlayers, diagnoseTeam, topFindings } from "@/lib/analysis/weaknesses";
import { activeTeam } from "@/lib/active-team";
import { filterBySeason, listSeasons } from "@/lib/seasons";
import { listMatches } from "@/lib/store";

export const dynamic = "force-dynamic";

const ROLE_TR: Record<string, string> = {
  duelist: "Duelist",
  initiator: "Initiator",
  controller: "Controller",
  sentinel: "Sentinel",
  flex: "Flex",
};

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const { season } = await searchParams;
  const team = await activeTeam();

  if (!team) {
    return (
      <div className="mx-auto mt-16 max-w-xl text-center">
        <h1 className="text-2xl font-bold">
          Premier <span className="text-accent">Lab</span>
        </h1>
        <p className="mt-3 leading-relaxed text-muted">
          Takımınızın son maçlarını girin; bireysel + takımsal zayıflıkları teşhis edip
          her biri için somut antrenman aksiyonu üretelim. Feel-good dashboard değil —
          karar aracı.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/team"
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            Takımını kur
          </Link>
          <SeedButton label="Önce demo verisiyle dene" />
        </div>
        <p className="mt-4 text-xs text-muted">
          En hızlı yol: Takım sayfasında senkron ayarlarını (API anahtarı + Premier takım
          adı) girip &quot;Şimdi senkronize et&quot; — takım, kadro ve maçlar otomatik kurulur.
        </p>
      </div>
    );
  }

  const allMatches = listMatches(team.id);
  const seasons = listSeasons(allMatches);
  const matches = filterBySeason(allMatches, season);

  if (allMatches.length === 0) {
    return (
      <div className="mx-auto mt-16 max-w-xl text-center">
        <h1 className="text-xl font-bold">{team.name}</h1>
        <p className="mt-3 text-muted">
          Henüz maç yok. Analiz için en az 3-5 maç girin — ne kadar çok maç, o kadar
          güvenilir teşhis.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/matches/new"
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            Maç ekle
          </Link>
          <SeedButton />
        </div>
      </div>
    );
  }

  const tm = computeTeamMetrics(matches);
  const pms = computePlayerMetrics(team, matches);

  // Momentum: son yarı vs önceki yarı (maçlar yeniden eskiye sıralı)
  const trend = (() => {
    if (matches.length < 6) return null;
    const half = Math.floor(matches.length / 2);
    const recent = computeTeamMetrics(matches.slice(0, half));
    const prev = computeTeamMetrics(matches.slice(half));
    const rows = [
      { label: "Round WR", r: recent.roundWR.value, p: prev.roundWR.value },
      { label: "Attack WR", r: recent.attackWR.value, p: prev.attackWR.value },
      { label: "Defense WR", r: recent.defenseWR.value, p: prev.defenseWR.value },
      { label: "Pistol WR", r: recent.pistolWR.value, p: prev.pistolWR.value },
    ].filter((x) => x.r !== null && x.p !== null);
    return rows.length > 0 ? { rows, n: half } : null;
  })();
  const teamFindings = diagnoseTeam(tm);
  const playerFindings = diagnosePlayers(pms);
  const top = topFindings(teamFindings, playerFindings, 4);
  const rest = [...teamFindings, ...playerFindings].filter(
    (f) => !top.some((t) => t.id === f.id)
  );

  return (
    <div>
      {/* Başlık + form */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {team.name}{" "}
            {team.tag && <span className="font-mono text-sm text-muted">#{team.tag}</span>}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {season ? `Sezon filtresi aktif · ` : ""}
            {tm.games} maç · {team.division ? `Division ${team.division} · ` : ""}
            {matches.length > 0 && (
              <>
                {new Date(matches[matches.length - 1].date).toLocaleDateString("tr-TR")} –{" "}
                {new Date(matches[0].date).toLocaleDateString("tr-TR")}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {tm.formLine.slice(-8).map((f, i) => (
            <span
              key={i}
              title={f.label}
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                f.won ? "bg-ok" : "bg-accent"
              }`}
            />
          ))}
          <span className="ml-2 font-mono text-sm">
            {tm.wins}W-{tm.losses}L
          </span>
        </div>
      </div>

      {seasons.length > 0 && (
        <div className="mt-4">
          <SeasonFilter seasons={seasons} current={season} basePath="/" />
        </div>
      )}

      {matches.length === 0 && (
        <p className="mt-8 text-muted">
          Bu sezonda kayıtlı maç yok — başka bir sezon seçin veya senkronla eski
          maçları çekin.
        </p>
      )}

      {matches.length > 0 && (
      <>
      {/* Özet kutular */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatBox label="Round WR" value={pct(tm.roundWR.value)} tone={toneOf(tm.roundWR.value, 0.53, 0.47)} sub={`${tm.roundWR.num}/${tm.roundWR.den}`} />
        <StatBox label="Attack WR" value={pct(tm.attackWR.value)} tone={toneOf(tm.attackWR.value, 0.52, 0.44)} sub={`${tm.attackWR.num}/${tm.attackWR.den}`} />
        <StatBox label="Defense WR" value={pct(tm.defenseWR.value)} tone={toneOf(tm.defenseWR.value, 0.52, 0.44)} sub={`${tm.defenseWR.num}/${tm.defenseWR.den}`} />
        <StatBox label="Pistol WR" value={pct(tm.pistolWR.value)} tone={toneOf(tm.pistolWR.value, 0.5, 0.4)} sub={`${tm.pistolWR.num}/${tm.pistolWR.den}`} />
        <StatBox label="Post-plant" value={pct(tm.postPlantWR.value)} tone={toneOf(tm.postPlantWR.value, 0.6, 0.5)} sub={tm.postPlantWR.den > 0 ? `${tm.postPlantWR.num}/${tm.postPlantWR.den}` : "veri yok"} />
        <StatBox label="Trade Verimi" value={pct(tm.tradeEfficiency.value)} tone={toneOf(tm.tradeEfficiency.value, 0.42, 0.32)} sub={tm.tradeEfficiency.den > 0 ? `${tm.tradeEfficiency.num}/${tm.tradeEfficiency.den} ölüm` : "veri yok"} />
      </div>

      {/* Öncelikli aksiyonlar */}
      <Section
        title="Öncelikli Aksiyonlar"
        sub="Bu hafta antrenmanda ne çalışmalısınız — önem ve örneklem güvenine göre sıralı."
      >
        {top.length === 0 ? (
          <Card>
            <p className="text-sm text-muted">
              Eşikleri aşan belirgin bir zayıflık bulunamadı. Örneklem küçükse (az maç)
              teşhis motoru konuşmaz — daha fazla maç ekleyin.
            </p>
          </Card>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {top.map((f, i) => (
              <FindingCard key={f.id} f={f} rank={i + 1} />
            ))}
          </div>
        )}
      </Section>

      {/* Grafikler */}
      <div className="mt-8 grid gap-3 lg:grid-cols-2">
        <Card title="Round tipi kazanma oranı">
          <RoundTypeBars
            data={[
              { name: "Pistol", wr: tm.pistolWR.value !== null ? tm.pistolWR.value * 100 : null, sample: `${tm.pistolWR.num}/${tm.pistolWR.den}` },
              { name: "Eco", wr: tm.buyWR.eco.value !== null ? tm.buyWR.eco.value * 100 : null, sample: `${tm.buyWR.eco.num}/${tm.buyWR.eco.den}` },
              { name: "Force", wr: tm.buyWR.force.value !== null ? tm.buyWR.force.value * 100 : null, sample: `${tm.buyWR.force.num}/${tm.buyWR.force.den}` },
              { name: "Full-buy", wr: tm.buyWR.full.value !== null ? tm.buyWR.full.value * 100 : null, sample: `${tm.buyWR.full.num}/${tm.buyWR.full.den}` },
              { name: "Post-plant", wr: tm.postPlantWR.value !== null ? tm.postPlantWR.value * 100 : null, sample: `${tm.postPlantWR.num}/${tm.postPlantWR.den}` },
              { name: "Retake", wr: tm.retakeWR.value !== null ? tm.retakeWR.value * 100 : null, sample: `${tm.retakeWR.num}/${tm.retakeWR.den}` },
            ]}
          />
        </Card>
        <Card title="Form eğrisi (round farkı, eski → yeni)">
          <FormChart data={tm.formLine} />
        </Card>
        {trend && (
          <div className="lg:col-span-2">
          <Card title={`Momentum — son ${trend.n} maç vs önceki ${trend.n} maç`}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {trend.rows.map((t) => {
                const delta = (t.r! - t.p!) * 100;
                const up = delta >= 2;
                const down = delta <= -2;
                return (
                  <div key={t.label} className="rounded-md bg-surface p-3">
                    <div className="text-[11px] uppercase tracking-wider text-muted">{t.label}</div>
                    <div className="mt-1 font-mono text-lg font-bold">{pct(t.r)}</div>
                    <div
                      className={`mt-0.5 font-mono text-xs ${
                        up ? "text-ok" : down ? "text-accent" : "text-muted"
                      }`}
                    >
                      {up ? "▲" : down ? "▼" : "•"} {delta >= 0 ? "+" : ""}
                      {delta.toFixed(0)} puan (önceki {pct(t.p)})
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          </div>
        )}
      </div>

      {/* Harita havuzu */}
      <Section
        title="Harita Havuzu"
        sub="Taraf dengesizliği ve saldırı tahmin edilebilirliği — rakip sizi buradan okur."
      >
        <MapPoolTable maps={tm.maps} />
      </Section>

      {/* Oyuncular */}
      <Section
        title="Oyuncular"
        sub="Mekanik ve oyun bilgisi ayrı puanlanır — yüksek HS% her zaman aim demek değildir. Detay için oyuncuya tıklayın."
      >
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">Oyuncu</th>
                <th className="px-3 py-2">Rol</th>
                <th className="px-3 py-2">ACS</th>
                <th className="px-3 py-2">K/D</th>
                <th className="px-3 py-2">ADR</th>
                <th className="px-3 py-2">HS%</th>
                <th className="px-3 py-2">KAST</th>
                <th className="px-3 py-2">FK:FD</th>
                <th className="px-3 py-2">Mekanik</th>
                <th className="px-3 py-2">Bilgi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pms
                .filter((pm) => pm.games > 0)
                .sort((a, b) => (b.acs.value ?? 0) - (a.acs.value ?? 0))
                .map((pm) => (
                  <tr key={pm.player.id} className="bg-card hover:bg-surface">
                    <td className="px-3 py-2">
                      <Link
                        href={`/players/${pm.player.id}${season ? `?season=${encodeURIComponent(season)}` : ""}`}
                        className="font-semibold text-foreground underline-offset-2 hover:text-accent hover:underline"
                      >
                        {pm.player.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-xs text-muted">{ROLE_TR[pm.player.role]}</td>
                    <td className="px-3 py-2 font-mono">{num(pm.acs.value, 0)}</td>
                    <td className="px-3 py-2 font-mono">{num(pm.kd, 2)}</td>
                    <td className="px-3 py-2 font-mono">{num(pm.adr.value, 0)}</td>
                    <td className="px-3 py-2 font-mono">{num(pm.hsPct.value, 0)}%</td>
                    <td className="px-3 py-2 font-mono">{num(pm.kast.value, 0)}%</td>
                    <td className="px-3 py-2 font-mono">
                      {pm.fkfd.matches > 0 ? `${pm.fkfd.fk}:${pm.fkfd.fd}` : "—"}
                    </td>
                    <td className="px-3 py-2"><MiniBar value={pm.mechanics} /></td>
                    <td className="px-3 py-2"><MiniBar value={pm.gameSense} /></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Diğer bulgular */}
      {rest.length > 0 && (
        <Section
          title="Diğer Bulgular"
          sub="Öncelikli listeye girmeyen ama takipte tutulması gerekenler."
        >
          <div className="grid gap-3 lg:grid-cols-2">
            {rest.map((f) => (
              <FindingCard key={f.id} f={f} />
            ))}
          </div>
        </Section>
      )}

      <div className="mt-10 flex flex-wrap gap-3 border-t border-line pt-6">
        <Link
          href="/matches/new"
          className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          Maç ekle
        </Link>
        <SeedButton label="Demo verisine sıfırla" />
      </div>
      </>
      )}
    </div>
  );
}
