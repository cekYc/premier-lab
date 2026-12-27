// Hangi oran gerçekten zayıf ya da güçlü? Kendi takımınızın teşhisi de rakip
// planı da bu tek karardan beslenir.
import { TEAM_BENCHMARKS, type RateKey } from "./benchmarks";
import { confirmed, type Certainty, type Check } from "./certainty";
import { evidence, probAbove, probBelow, shrink, type Rate } from "./stats";
import type { TeamMetrics } from "./team-metrics";

/** Bulgu göstermek için gereken en az maç ve örneklem. */
export const MIN_RATE_MATCHES = 3;
export const MIN_SAMPLE = 8;

/** Üzerinde durulacak en küçük sapma: 5 puan, düşük oranlarda (takas) beşte biri. */
export const minGap = (typical: number): number => Math.min(0.05, typical / 5);

// Bir ölümün round'a etkisi, aynı eşik tablosundan: ilk ölüm takımı 5v5'ten
// (%50) 4v5'e (%31) düşürür; ilk kill ters yönde aynı farkı yaratır.
export const DEATH_SWING = 0.5 - TEAM_BENCHMARKS.openingLost.typical;
const OPENING_SWING =
  TEAM_BENCHMARKS.openingWon.typical - TEAM_BENCHMARKS.openingLost.typical;

/** Oran bir birim iyileşse kaç round kazandırır. Sonuç oranlarında 1'dir. */
const ROUND_VALUE: Partial<Record<RateKey, number>> = {
  openingRate: OPENING_SWING,
  trade: DEATH_SWING,
  // Pistolü kazanan, ardından gelen roundu da %80 kazanır; kaybeden %20.
  pistol: 1 + (2 * TEAM_BENCHMARKS.afterPistol.typical - 1),
};

/** Zayıflığı aranmayan oranlar: genel toplam ve doğası gereği düşük olan eco. */
const NOT_DIAGNOSED = ["round", "eco"] as const;
export type DiagnosedKey = Exclude<RateKey, (typeof NOT_DIAGNOSED)[number]>;

const isDiagnosed = (key: RateKey): key is DiagnosedKey =>
  !(NOT_DIAGNOSED as readonly RateKey[]).includes(key);

/**
 * Takımlar arasındaki gerçek farklar küçüktür (çoğu oranda 2-4 puan). Tahminler bu
 * kadar roundluk ağırlıkla ortalamaya çekilir; az veri büyük etki gibi görünmez.
 */
export const PRIOR_ROUNDS = 50;

export interface Signal {
  key: DiagnosedKey;
  rate: Rate;
  certainty: Certainty;
  probability: number;
  /** Ortalamaya göre maç başına kaybedilen (zayıf) ya da kazanılan (güçlü) round. */
  roundsPerMatch: number;
}

/** Küçük örneklemi ortalamaya çekerek maç başına round karşılığını hesaplar. */
const roundsPerMatch = (key: RateKey, r: Rate): number => {
  const { typical } = TEAM_BENCHMARKS[key];
  const estimate = shrink(r.num, r.den, typical, PRIOR_ROUNDS);
  return (Math.abs(typical - estimate) * r.den * (ROUND_VALUE[key] ?? 1)) / Math.max(r.matches, 1);
};

export const weakSignals = (metrics: TeamMetrics): Signal[] =>
  bySize(confirmed(weakChecks(metrics)));

export const weakChecks = (metrics: TeamMetrics): (Check<Signal> | null)[] =>
  rateChecks(
    metrics,
    (value, typical) => typical - value,
    (r, typical) => probBelow(r.num, r.den, typical)
  );

export const strongSignals = (metrics: TeamMetrics): Signal[] =>
  bySize(
    confirmed(
      rateChecks(
        metrics,
        (value, typical) => value - typical,
        (r, typical) => probAbove(r.num, r.den, typical)
      )
    )
  );

const bySize = (signals: Signal[]): Signal[] =>
  signals.sort((a, b) => b.roundsPerMatch * b.probability - a.roundsPerMatch * a.probability);

function rateChecks(
  metrics: TeamMetrics,
  gapOf: (value: number, typical: number) => number,
  probabilityOf: (r: Rate, typical: number) => number
): (Check<Signal> | null)[] {
  // Rakibin ekonomisi biliniyorsa genel full buy oranı aynı şeyi ikinci kez söyler
  const redundant = (key: RateKey) => key === "full" && metrics.rates.evenBuy.den >= MIN_SAMPLE;
  return (Object.keys(TEAM_BENCHMARKS) as RateKey[])
    .filter(isDiagnosed)
    .filter((key) => !redundant(key))
    .map((key): Check<Signal> | null => {
      const r = metrics.rates[key];
      const { typical } = TEAM_BENCHMARKS[key];
      if (r.value === null || r.matches < MIN_RATE_MATCHES || r.den < MIN_SAMPLE) return null;
      const probability = probabilityOf(evidence(r), typical);
      return {
        probability,
        matches: r.matches,
        build: gapOf(r.value, typical) >= minGap(typical)
          ? (certainty) => ({ key, rate: r, certainty, probability, roundsPerMatch: roundsPerMatch(key, r) })
          : null,
      };
    });
}
