// Analiz testleri için küçük maç kurucuları. Bütün adlar uydurmadır.
import { resultOf, type Match, type PlayerMatchStats, type RoundRecord } from "@/lib/domain/types";

export const round = (number: number, fields: Partial<RoundRecord> = {}): RoundRecord => ({
  number,
  won: false,
  ...fields,
});

export const playerStats = (
  playerId: string,
  fields: Partial<PlayerMatchStats> = {}
): PlayerMatchStats => ({ playerId, kills: 0, deaths: 0, assists: 0, ...fields });

let nextId = 1;

/** Skor yazılmadıysa roundlardan sayılır. */
export function match(fields: Partial<Match> = {}): Match {
  const roundsWon = fields.roundsWon ?? fields.rounds?.filter((r) => r.won).length ?? 0;
  const roundsLost = fields.roundsLost ?? (fields.rounds?.length ?? 0) - roundsWon;
  return {
    id: `m${nextId++}`,
    teamId: "t1",
    source: "manual",
    date: "2026-11-15T12:00:00.000Z",
    map: "Bind",
    opponent: "Rakip",
    matchType: "premier",
    result: resultOf(roundsWon, roundsLost),
    playerStats: [],
    ...fields,
    roundsWon,
    roundsLost,
  };
}
