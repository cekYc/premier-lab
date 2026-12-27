import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NoTeam } from "@/components/team/no-team";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { EmptyState, PageHeader, Section, TableFrame, tableClass as t } from "@/components/ui/layout";
import { DASH, num } from "@/lib/analysis/format";
import {
  MIN_LINEUP_MATCHES,
  playerFits,
  suggestLineup,
  type CurrentLineup,
  type LineupResult,
  type Slot,
} from "@/lib/analysis/lineup";
import { computePlayerMetrics } from "@/lib/analysis/player-metrics";
import { ROLE_LABEL } from "@/lib/domain/labels";
import { ROLES, type Role } from "@/lib/domain/types";
import { activeTeam } from "@/lib/server/active-team";
import { listMatches } from "@/lib/server/store";

export const metadata: Metadata = { title: "Dizilim" };

export default async function LineupPage() {
  const team = await activeTeam();
  if (!team) return <NoTeam />;
  const matches = listMatches(team.id);
  const metrics = computePlayerMetrics(team, matches);
  const fits = playerFits(metrics, matches);
  const lineup = suggestLineup(fits);
  const waiting = metrics.filter((m) => m.matches < MIN_LINEUP_MATCHES);

  return (
    <>
      <PageHeader
        title="Dizilim"
        description="Her oyuncunun oyun tarzı rollerin beklentisiyle karşılaştırılır, sonra beş role en uygun beş kişi yerleştirilir. Bu bir öneridir; rol değişikliğini önce scrim'de deneyin."
      />

      {lineup.ok ? (
        <>
          <Verdict lineup={lineup} />
          <ul className="mt-5 divide-y divide-line rounded-xl border border-line bg-surface">
            {lineup.slots.map((s) => (
              <SlotRow key={s.role} slot={s} />
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title="Öneri için veri yetmiyor">
          <p>
            {lineup.reason === "players"
              ? `En az ${MIN_LINEUP_MATCHES} maçı olan 5 oyuncu gerekiyor, şu an ${lineup.ready} oyuncu var.`
              : "Beş rolü dolduracak kadar ayrıntılı oyuncu istatistiği yok. İlk kill, ilk ölüm ve KAST girildikçe öneri oluşur."}
          </p>
        </EmptyState>
      )}

      {fits.length > 0 && (
        <Section
          title="Rol uyumu"
          description="0-100 puan. Koyu olan oyuncunun bugünkü rolü, altı çizili olan en yüksek puanı."
        >
          <TableFrame label="Rol uyumu">
            <table className={t.table}>
              <thead className={t.head}>
                <tr>
                  <th className={t.corner}>Oyuncu</th>
                  {ROLES.map((r) => (
                    <th key={r} className={t.th}>
                      {ROLE_LABEL[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fits.map((p) => (
                  <tr key={p.metrics.player.id} className={t.row}>
                    <th scope="row" className={t.rowHead}>
                      <Link href={`/players/${p.metrics.player.id}`} className="font-semibold underline-offset-4 hover:underline">
                        {p.metrics.player.name}
                      </Link>
                      <span className="block text-sm font-normal text-ink-2">{p.metrics.matches} maç</span>
                    </th>
                    {ROLES.map((r) => {
                      const current = p.metrics.player.role === r;
                      const { score } = p.fits[r];
                      return (
                        <td key={r} className={t.td}>
                          <span
                            className={cn(
                              "inline-flex min-w-11 justify-center rounded-md px-2 py-1",
                              current && "bg-ink font-semibold text-bg",
                              p.best === r && "underline decoration-2 underline-offset-4"
                            )}
                          >
                            {score === null ? DASH : num(score)}
                            {current && <span className="sr-only"> (bugünkü rolü)</span>}
                            {p.best === r && <span className="sr-only"> (en uygun rol)</span>}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
          {waiting.length > 0 && (
            <p className="mt-3 text-sm text-ink-2">
              {MIN_LINEUP_MATCHES} maçı dolmadığı için hesaba katılmayanlar: {waiting.map((m) => m.player.name).join(", ")}
            </p>
          )}
        </Section>
      )}
    </>
  );
}

const names = (roles: readonly Role[]) => roles.map((r) => ROLE_LABEL[r]).join(", ");

const incomplete = ({ missing, unproven }: Extract<CurrentLineup, { complete: false }>): string =>
  missing.length > 0
    ? `Bugünkü rollerde ${names(missing)} oynayan yok.`
    : unproven.length > 0
      ? `${names(unproven)} oynayanın istatistiği karşılaştırma için yetersiz.`
      : "Bugünkü rollerin istatistiği karşılaştırma için yetersiz.";

function Verdict({ lineup }: { lineup: Extract<LineupResult, { ok: true }> }) {
  const { changes, total, current } = lineup;
  const gain = current.complete ? Math.round(total - current.total) : null;
  return (
    <div>
      <h2 className="text-2xl">
        {changes === 0 ? "Bugünkü roller en uygun dizilim" : `${changes} oyuncu için rol değişikliği önerisi`}
      </h2>
      <p className="mt-1.5 max-w-[62ch] text-ink-2">
        {!current.complete
          ? incomplete(current)
          : changes === 0
            ? "Hiçbir değişiklik toplam uyumu belirgin biçimde artırmıyor."
            : `Toplam uyum ${num(current.total)} puandan ${num(total)} puana çıkıyor (en fazla 500)${gain !== null && gain < 20 ? ". Fark küçük; acele etmeyin." : "."}`}
      </p>
    </div>
  );
}

function SlotRow({ slot }: { slot: Slot }) {
  const { player } = slot.player.metrics;
  const fit = slot.player.fits[slot.role];
  const { experience } = fit;
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-5 py-4 sm:grid-cols-[8rem_1fr_auto]">
      <span className="text-ink-2 max-sm:col-span-2">{ROLE_LABEL[slot.role]}</span>
      <div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href={`/players/${player.id}`} className="text-lg font-bold wide underline-offset-4 hover:underline">
            {player.name}
          </Link>
          {slot.changed && (
            <Badge tone="warn">
              {ROLE_LABEL[player.role]}
              <ArrowRight aria-label="yerine" className="size-3.5" />
              {ROLE_LABEL[slot.role]}
            </Badge>
          )}
        </p>
        <p className="text-[0.9375rem] text-ink-2">
          {fit.strengths.length > 0 && `Güçlü yanı: ${fit.strengths.join(", ")}. `}
          {slot.role === "flex"
            ? "Puan, dört rolün ortalamasıdır."
            : experience === null
              ? "Ajan girilmediği için bu roldeki deneyimi bilinmiyor."
              : experience === 0
                ? `Bu rolde kayıtlı maçı yok${slot.changed ? ", önce ajan çalışmalı" : ""}.`
                : `Bu rolde ${experience} maç oynadı.`}
        </p>
      </div>
      <p className="text-right text-2xl font-bold tabular-nums wide">
        {num(slot.score)}
        <span className="sr-only"> puan</span>
      </p>
    </li>
  );
}
