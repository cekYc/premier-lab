import { Plus } from "lucide-react";
import Link from "next/link";
import { FindingList, FocusCard } from "@/components/analysis/finding";
import { MapTable } from "@/components/analysis/map-table";
import { RatePanels } from "@/components/analysis/rate-panels";
import { SeasonFilter } from "@/components/analysis/season-filter";
import { TrendList } from "@/components/analysis/trend";
import { FormChart } from "@/components/charts/form-chart";
import { SyncButton } from "@/components/matches/sync-button";
import { DemoButton } from "@/components/team/demo-button";
import { Welcome } from "@/components/team/welcome";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel, Section } from "@/components/ui/layout";
import { diagnose, weeklyFocus } from "@/lib/analysis/findings";
import { MIN_RATE_MATCHES, MIN_SAMPLE } from "@/lib/analysis/signals";
import { computePlayerMetrics } from "@/lib/analysis/player-metrics";
import { computeTeamMetrics, computeTrend, type TeamMetrics } from "@/lib/analysis/team-metrics";
import { isDemoTeam } from "@/lib/demo/demo";
import { filterBySeason, listSeasons } from "@/lib/domain/seasons";
import { formatDate } from "@/lib/domain/time";
import { activeTeam } from "@/lib/server/active-team";
import { readSettings } from "@/lib/server/settings";
import { listMatches } from "@/lib/server/store";

/** Bu kadar maçtan önce bulgu çıkmaması normaldir. */
const ENOUGH_MATCHES = 12;

export default async function OverviewPage({ searchParams }: PageProps<"/">) {
  const team = await activeTeam();
  if (!team) return <Welcome />;

  const { season } = await searchParams;
  const selected = typeof season === "string" ? season : undefined;
  const all = listMatches(team.id);
  const matches = filterBySeason(all, selected);
  const demo = isDemoTeam(team.id);
  const actions = (
    <>
      {demo ? <DemoButton remove /> : <SyncButton teamId={team.id} ready={Boolean(readSettings().apiKey)} />}
      <ButtonLink href="/matches/new" variant="primary">
        <Plus aria-hidden className="size-4" />
        Maç ekle
      </ButtonLink>
    </>
  );

  if (all.length === 0)
    return (
      <>
        <PageHeader title={team.name} actions={actions} />
        <EmptyState title="Henüz maç yok">
          <p>
            Maçlarınızı otomatik alın ya da maç sonu ekranından elle girin. İlk bulgular genelde 5-8 maçtan sonra
            belirginleşir.
          </p>
        </EmptyState>
      </>
    );

  const metrics = computeTeamMetrics(matches);
  const findings = diagnose(metrics, computePlayerMetrics(team, matches));
  const focus = weeklyFocus(findings);
  const rest = findings.filter((f) => !focus.includes(f));
  const trend = computeTrend(matches);
  const [lead, ...others] = focus;

  return (
    <>
      <PageHeader
        title={team.name}
        description={
          matches.length === 0
            ? "Bu sezonda kayıtlı maç yok."
            : `${matches.length} maçta ${metrics.wins} galibiyet, ${metrics.losses} mağlubiyet${
                metrics.draws > 0 ? `, ${metrics.draws} beraberlik` : ""
              }. Son maç ${formatDate(matches[0].date)}.`
        }
        actions={actions}
      >
        <SeasonFilter seasons={listSeasons(all)} current={selected} path="/" />
      </PageHeader>

      {matches.length > 0 && (
        <>
          <section aria-labelledby="odak">
            <h2 id="odak" className="mb-4 text-xl">
              Bu haftanın odağı
            </h2>
            {lead ? (
              <div className="space-y-4">
                <FocusCard finding={lead} lead />
                {others.length > 0 && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {others.map((f) => (
                      <FocusCard key={f.id} finding={f} />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NothingProven metrics={metrics} />
            )}
          </section>

          <div className="mt-12 grid gap-4 lg:grid-cols-[3fr_2fr]">
            <Panel>
              <h2 className="text-lg">Son maçlar</h2>
              <p className="mb-2 text-sm text-ink-2">Round farkı, eskiden yeniye</p>
              <FormChart form={metrics.form} />
            </Panel>
            <Panel>
              <h2 className="text-lg">Gidişat</h2>
              {trend ? (
                <>
                  <p className="mb-2 text-sm text-ink-2">
                    Son {trend.size} maç, önceki {trend.size} maça göre
                  </p>
                  <TrendList trend={trend} />
                </>
              ) : (
                <p className="mt-2 text-ink-2">Karşılaştırma için en az 6 maç gerekiyor.</p>
              )}
            </Panel>
          </div>

          {rest.length > 0 && (
            <Section title="Diğer bulgular" description="Odağa girmeyen ama kanıtı olan konular.">
              <FindingList findings={rest} />
            </Section>
          )}

          <Section
            title="Takım rakamları"
            description="Dikey çizgi ortalama bir takımı gösterir. Renk yalnızca fark şansla açıklanamayacak kadar belirginse kullanılır."
          >
            <RatePanels metrics={metrics} />
          </Section>

          <Section
            title="Haritalar"
            action={
              <Link href="/opponents" className="text-[0.9375rem] font-medium underline underline-offset-4">
                Rakiple karşılaştır
              </Link>
            }
          >
            <MapTable maps={metrics.maps} />
          </Section>
        </>
      )}
    </>
  );
}

/** Bulgu çıkmadıysa nedenini söyler: ayrıntı mı eksik, maç mı az, gerçekten mi yok? */
function NothingProven({ metrics }: { metrics: TeamMetrics }) {
  const { round, ...details } = metrics.rates;
  const measurable = Object.values(details).some((r) => r.den >= MIN_SAMPLE);
  const losing = round.matches >= MIN_RATE_MATCHES && round.value !== null && round.value < 0.45;
  if (!measurable && metrics.matches >= MIN_RATE_MATCHES)
    return (
      <EmptyState title="Neyin eksik olduğunu görmek için ayrıntı gerekiyor">
        <p>
          {losing && "Roundların yarısından azını alıyorsunuz, ama nedeni yalnızca skordan anlaşılmaz. "}
          Maçlara round özeti ya da oyuncu istatistiği ekleyin; Maçlar sayfasından bir maçı açıp Düzenle&apos;ye basın.
        </p>
      </EmptyState>
    );
  return (
    <EmptyState title="Henüz kanıtlanmış bir zayıflık yok">
      <p>
        {metrics.matches < ENOUGH_MATCHES
          ? `${metrics.matches} maçta yalnızca çok büyük sorunlar kanıtlanabilir. Maç ekledikçe burası dolacak.`
          : "Ortalamanın belirgin altında kaldığınız bir alan çıkmadı. Aşağıdaki oranlardan kendi hedefinizi seçebilirsiniz."}
      </p>
    </EmptyState>
  );
}
