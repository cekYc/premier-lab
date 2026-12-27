// Hangi bulguya güvenilir?
//
// Bir raporda onlarca oran aynı anda denetlenir. Her biri için "%95 emin" olmak
// yetmez: 20 denetimden biri şansla da geçer ve tamamen ortalama bir takım bile
// zayıflık listesi alır. Bu yüzden rapordaki BÜTÜN denetimler tek listede
// toplanır ve Benjamini-Hochberg yöntemiyle elenir: denetim arttıkça eşik sıkılaşır.

export type Certainty = "yüksek" | "orta" | "düşük";

/**
 * Benjamini-Hochberg payları; küçük olan daha sıkıdır. Değerler benzetimle seçildi:
 * tamamen ortalama takımların raporlarında (5-12 maç) %2 oranında "orta" ya da
 * "yüksek", %16-24 oranında yalnızca "düşük" bulgu çıkıyor (tests/false-alarm.test.ts).
 */
const STRICTNESS: Record<Certainty, number> = { yüksek: 0.02, orta: 0.1, düşük: 0.5 };

/** Denetim sayısı ne olursa olsun, tek başına bu kadar emin olunmayan bulgu gösterilmez. */
export const MIN_PROBABILITY = 0.95;

/** Bu kadar maça dayanmayan bulgu o düzeye çıkamaz: birkaç maç bir gün kötü geçmiş olabilir. */
const MIN_MATCHES: [Certainty, number][] = [
  ["yüksek", 5],
  ["orta", 3],
  ["düşük", 0],
];

export interface Check<T> {
  /** Sapmanın gerçek olma olasılığı (0-1). */
  probability: number;
  /** Denetimin dayandığı maç sayısı. */
  matches: number;
  /** Sapma anlamlı büyüklükteyse bulguyu kurar; değilse null (denetim yine sayılır). */
  build: ((certainty: Certainty) => T) | null;
}

const LEVELS = Object.keys(STRICTNESS) as Certainty[];

/** Yapılan bütün denetimlerden, şansla açıklanması zor olanların bulgularını döndürür. */
export function confirmed<T>(checks: readonly (Check<T> | null)[]): T[] {
  const ranked = checks
    .filter((c): c is Check<T> => c !== null)
    .sort((a, b) => b.probability - a.probability);
  const passing = (share: number) =>
    ranked.reduce(
      (last, c, i) => (1 - c.probability <= ((i + 1) / ranked.length) * share ? i + 1 : last),
      0
    );
  const limits = LEVELS.map((level) => passing(STRICTNESS[level]));
  return ranked.flatMap((c, i) => {
    const byEvidence = limits.findIndex((count) => i < count);
    if (byEvidence < 0 || !c.build || c.probability < MIN_PROBABILITY) return [];
    const byMatches = MIN_MATCHES.findIndex(([, matches]) => c.matches >= matches);
    return [c.build(LEVELS[Math.max(byEvidence, byMatches)])];
  });
}
