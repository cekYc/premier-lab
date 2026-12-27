import { Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FindingList, FocusCard } from "@/components/analysis/finding";
import { MapTable } from "@/components/analysis/map-table";
import { RatePanels } from "@/components/analysis/rate-panels";
import { SeasonFilter } from "@/components/analysis/season-filter";
import { Result } from "@/components/matches/result";
import { SyncButton } from "@/components/matches/sync-button";
import { MapAdviceBoard } from "@/components/scouting/map-advice";
import { DeleteTeamButton } from "@/components/team/delete-team-button";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader, Section } from "@/components/ui/layout";
import { TEAM_BENCHMARKS } from "@/lib/analysis/benchmarks";
import { pct } from "@/lib/analysis/format";
import { gamePlan, mapAdvice, threats } from "@/lib/analysis/scouting";
import { computeTeamMetrics } from "@/lib/analysis/team-metrics";
import { isDemoTeam } from "@/lib/demo/demo";
import { divisionLabel } from "@/lib/domain/game";
import { filterBySeason, listSeasons } from "@/lib/domain/seasons";
import { formatShortDate } from "@/lib/domain/time";
import { activeTeam } from "@/lib/server/active-team";
import { readSettings } from "@/lib/server/settings";
import { getTeam, listMatches } from "@/lib/server/store";

export async function generateMetadata({ params }: PageProps<"/opponents/[id]">): Promise<Metadata> {
  return { title: getTeam((await params).id)?.name ?? "Rakip" };
}

export default async function OpponentPage({ params, searchParams }: PageProps<"/opponents/[id]">) {
  const { id } = await params;
  const { season } = await searchParams;
  const opponent = getTeam(id);
  if (opponent?.kind !== "opponent") notFound();

  const selected = typeof season === "string" ? season : undefined;
  const all = listMatches(id);
  const matches = filterBySeason(all, selected);
  const them = computeTeamMetrics(matches);
  const plan = gamePlan(them);
  const strengths = threats(them);
  const { apiKey, mapPool } = readSettings();

  const own = await activeTeam();
  const ourMatches = own ? filterBySeason(listMatches(own.id), selected) : [];

  return (
    <>
      <PageHeader
        back={{ href: "/opponents", label: "Rakipler" }}
        title={opponent.name}
        description={[
          opponent.tag && `#${opponent.tag}`,
          divisionLabel(opponent.division),
          matches.length > 0 && `${matches.length} maçta ${them.wins} galibiyet, ${them.losses} mağlubiyet`,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            {!isDemoTeam(id) && <SyncButton teamId={id} ready={Boolean(apiKey)} />}
            <ButtonLink href={`/matches/new?team=${id}`}>
              <Plus aria-hidden className="size-4" />
              Maç ekle
            </ButtonLink>
            <ButtonLink href={`/opponents/${id}/edit`} variant="quiet">
              <Pencil aria-hidden className="size-4" />
              Düzenle
            </ButtonLink>
            <DeleteTeamButton id={id} name={opponent.name} doneHref="/opponents" label="Rakibi sil" />
          </>
        }
      >
        <SeasonFilter seasons={listSeasons(all)} current={selected} path={`/opponents/${id}`} />
      </PageHeader>

      {matches.length === 0 ? (
        <EmptyState title="Bu rakibin kayıtlı maçı yok">
          <p>Maçlarını otomatik alın ya da VOD&apos;larından elle girin. Dört beş maç, oyun planı için iyi bir başlangıçtır.</p>
        </EmptyState>
      ) : (
        <>
          <section aria-labelledby="plan">
            <h2 id="plan" className="mb-4 text-xl">
              Oyun planı
            </h2>
            {plan.length === 0 ? (
              <EmptyState title="Belirgin bir açıkları görünmüyor">
                <p>Ya dengeli bir takım ya da maç sayısı az. Harita seçimine ve kendi oyununuza odaklanın.</p>
              </EmptyState>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {plan.slice(0, 4).map((f) => (
                  <FocusCard key={f.id} finding={f} rival />
                ))}
              </div>
            )}
            {plan.length > 4 && (
              <div className="mt-4">
                <FindingList findings={plan.slice(4)} rival />
              </div>
            )}
          </section>

          {strengths.length > 0 && (
            <Section title="Dikkat edin" description="Rakibin ortalamanın belirgin üstünde olduğu yerler.">
              <ul className="flex flex-wrap gap-x-10 gap-y-4">
                {strengths.map((s) => (
                  <li key={s.key}>
                    <span className="block text-3xl font-bold wide">{pct(s.rate.value)}</span>
                    <span className="block font-medium">{TEAM_BENCHMARKS[s.key].label}</span>
                    <span className="block text-sm text-ink-2">ortalama {pct(TEAM_BENCHMARKS[s.key].typical)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section
            title="Harita yasaklama"
            description="Yalnızca playoff'ta harita yasaklanır; haftalık maçların haritası bellidir. Haritalar, iki takımın round kazanma oranına göre karşılaştırıldı."
            action={
              <Link href="/settings#havuz" className="text-[0.9375rem] font-medium underline underline-offset-4">
                Harita havuzunu düzenle
              </Link>
            }
          >
            {ourMatches.length > 0 ? (
              <MapAdviceBoard advice={mapAdvice(computeTeamMetrics(ourMatches), them, mapPool)} />
            ) : (
              <p className="text-ink-2">
                {selected
                  ? "Bu sezonda kendi maçınız yok. Karşılaştırmak için tüm sezonları seçin."
                  : "Karşılaştırmak için önce kendi maçlarınızı ekleyin."}
              </p>
            )}
          </Section>

          <Section title="Rakamları" description="Dikey çizgi ortalama bir takımı gösterir.">
            <RatePanels metrics={them} />
          </Section>

          <Section title="Haritaları">
            <MapTable maps={them.maps} />
          </Section>

          <Section title="Maçları" description="Skorlar rakibin gözünden.">
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {matches.map((m) => (
                <li key={m.id} className="relative flex items-center gap-5 px-5 py-3 hover:bg-sunken">
                  <span className="w-24 shrink-0">
                    <Result match={m} />
                  </span>
                  <Link href={`/matches/${encodeURIComponent(m.id)}`} className="min-w-0 flex-1 truncate font-semibold after:absolute after:inset-0">
                    {m.map}
                    <span className="font-normal text-ink-2">, {m.opponent}</span>
                  </Link>
                  <span className="text-sm text-ink-2">{formatShortDate(m.date)}</span>
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </>
  );
}
