// Testlerde kullanılan tohumlu rastgelelik: her çalıştırmada aynı sonuç.

export type Random = () => number;

/** Park-Miller üreteci: 0 ile 1 arası sayılar. */
export function seeded(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

export const chance = (random: Random, probability: number): boolean => random() < probability;

export const pickOne = <T>(random: Random, items: readonly T[]): T =>
  items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/** `n` denemede kaç başarı. */
export const binomial = (random: Random, n: number, p: number): number =>
  Array.from({ length: n }, () => chance(random, p)).filter(Boolean).length;
