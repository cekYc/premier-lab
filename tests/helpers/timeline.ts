// Beşe beş bir round'u kısa yazmak için: a1-a5 "A" takımı, b1-b5 "B" takımı.
import {
  deriveStats,
  type DerivedStats,
  type Kill,
  type TimelineRound,
} from "@/lib/analysis/timeline";

const ids = (team: string) => [1, 2, 3, 4, 5].map((n) => `${team}${n}`);

export const PLAYERS = [
  ...ids("a").map((id) => ({ id, team: "A" })),
  ...ids("b").map((id) => ({ id, team: "B" })),
];
export const TEAM_OF = new Map(PLAYERS.map((p) => [p.id, p.team]));

export const kill = (
  timeMs: number,
  killer: string,
  victim: string,
  assistants: string[] = []
): Kill => ({ timeMs, killer, victim, assistants });

/** Düşme ya da kendi yeteneğiyle ölüm. */
export const suicide = (timeMs: number, victim: string): Kill => ({
  timeMs,
  killer: null,
  victim,
  assistants: [],
});

export const spikeDeath = (timeMs: number, victim: string): Kill => ({
  ...suicide(timeMs, victim),
  spike: true,
});

/** Verilen oyuncular 10'ar saniye arayla ölür: takas olmaz. */
export const deaths = (fromMs: number, killer: string, victims: string[]): Kill[] =>
  victims.map((v, i) => kill(fromMs + i * 10_000, killer, v));

/** Tek round'un istatistikleri; oyuncu kimliğiyle okunur. */
export function statsOf(
  kills: Kill[],
  winner: "A" | "B" = "A",
  endMs?: number
): (id: string) => DerivedStats {
  return statsOfRounds([{ winner, kills, endMs }]);
}

export function statsOfRounds(rounds: TimelineRound[]): (id: string) => DerivedStats {
  const stats = deriveStats(PLAYERS, rounds);
  return (id) => stats.get(id)!;
}
