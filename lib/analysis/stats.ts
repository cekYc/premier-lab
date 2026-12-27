// Küçük örneklemle dürüst konuşmak için istatistik yardımcıları.
//
// 16 pistolün 7'sini kazanmak (%44) "pistolde zayıfsınız" demek değildir; şansla
// da olur. Bu yüzden bir oranın eşiğin altında OLMA OLASILIĞI hesaplanır ve
// bulgular ancak bu olasılık yeterince yüksekse gösterilir.

/** Pay/payda ile birlikte taşınan oran. `value: null` = veri yok. */
export interface Rate {
  value: number | null;
  num: number;
  den: number;
  /** Bu orana veri sağlayan maç sayısı. */
  matches: number;
}

export const rate = (num: number, den: number, matches: number): Rate => ({
  value: den > 0 ? num / den : null,
  num,
  den,
  matches,
});

/**
 * Maç maç biriken oran. Verisi olmayan maç atlanır; verisi olup hiç fırsat
 * çıkmayan maç (ör. pistol kazanılmayan) ise maç sayısına girer.
 */
export class RateSum {
  private num = 0;
  private den = 0;
  private matches = 0;

  add(part?: { won: number; played: number }): void {
    if (!part) return;
    this.num += part.won;
    this.den += part.played;
    this.matches += 1;
  }

  get rate(): Rate {
    return rate(this.num, this.den, this.matches);
  }
}

/** Aynı maçın roundları ne kadar az bağımsız: örneklem bu kadar küçültülür. */
const MATCH_EFFECT = 1.5;

/**
 * Kanıt gücü. Bir maçın roundları aynı rakibe, aynı günde, aynı kadroyla oynanır;
 * iki maçtan gelen 40 round, 40 bağımsız round kadar kanıt değildir. Maç başına
 * en fazla iki kez olan olaylar (pistol) küçültülmez.
 */
export function evidence(r: Rate): Rate {
  if (r.den <= 2 * r.matches) return r;
  return { ...r, num: Math.round(r.num / MATCH_EFFECT), den: Math.round(r.den / MATCH_EFFECT) };
}

/**
 * Gerçek oranın `target` değerinin altında olma olasılığı (0-1).
 * Düz önsel ile Beta sonsalı: tam sayı parametrelerde binom kuyruğuna eşittir.
 */
export function probBelow(num: number, den: number, target: number): number {
  if (den <= 0) return 0.5;
  if (target <= 0) return 0;
  if (target >= 1) return 1;
  const n = den + 1;
  let logTerm = n * Math.log(1 - target); // P(X = 0)
  const logOdds = Math.log(target) - Math.log(1 - target);
  let below = 0; // P(X <= num), X ~ Binom(n, target)
  for (let k = 0; k <= Math.min(num, n); k++) {
    below += Math.exp(logTerm);
    logTerm += Math.log(n - k) - Math.log(k + 1) + logOdds;
  }
  return Math.min(1, Math.max(0, 1 - below));
}

export const probAbove = (num: number, den: number, target: number): number =>
  1 - probBelow(num, den, target);

/** Standart normal dağılımın birikimli değeri (Abramowitz-Stegun 26.2.17). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly =
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const upper = (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * poly;
  return z >= 0 ? 1 - upper : upper;
}

/** İki oran arasındaki farkın en az `minGap` olma olasılığı: p(high) - p(low). */
export function probGap(high: Rate, low: Rate, minGap = 0): number {
  if (high.den === 0 || low.den === 0) return 0.5;
  // Agresti-Caffo: her örnekleme 1 kazanç + 1 kayıp ekler, küçük n'de de tutarlıdır
  const adj = (r: Rate) => ({ p: (r.num + 1) / (r.den + 2), n: r.den + 2 });
  const a = adj(high);
  const b = adj(low);
  const se = Math.sqrt((a.p * (1 - a.p)) / a.n + (b.p * (1 - b.p)) / b.n);
  return normalCdf((a.p - b.p - minGap) / se);
}

/** Küçük örneklemi `prior` değerine çeker: 1/1 galibiyet %100 sayılmaz. */
export const shrink = (num: number, den: number, prior: number, weight: number): number =>
  (num + prior * weight) / (den + weight);

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** [lo, hi] aralığını 0-100 puana taşır. */
export const scale = (v: number, lo: number, hi: number): number =>
  clamp(((v - lo) / (hi - lo)) * 100, 0, 100);

export const mean = (values: readonly number[]): number | null =>
  values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
