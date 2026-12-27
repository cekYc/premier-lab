// HenrikDev v4 maç yanıtını gerçekteki biçimiyle kuran yardımcılar.
//
// - Round'lar ve kill'lerin round numarası 0'dan başlar.
// - Süre dolduğunda round sonucu boş metindir.
// - Teslim olunan maçta oynanmayan roundlar rounds[] listesinin sonuna "Surrendered"
//   diye eklenir; teams[].rounds skoruna eklenmez.
// - Spike'ın öldürdüğü oyuncu kendi katili görünür ve 999 hasarlık olay yazılır.

export type Color = "Red" | "Blue";

const numbers = [1, 2, 3, 4, 5];
/** r1-r5 Red, b1-b5 Blue takımında. */
export const RED = numbers.map((n) => `r${n}`);
export const BLUE = numbers.map((n) => `b${n}`);
const colorOf = (puuid: string): Color => (puuid.startsWith("r") ? "Red" : "Blue");
export const enemyOf = (color: Color): Color => (color === "Red" ? "Blue" : "Red");

const actor = (puuid: string) => ({
  puuid,
  name: `Oyuncu ${puuid}`,
  tag: "TST",
  team: colorOf(puuid),
});

export function rawPlayer(puuid: string, fields: Record<string, unknown> = {}) {
  return {
    ...{ puuid, name: `Oyuncu ${puuid}`, tag: "TST", team_id: colorOf(puuid) },
    agent: { id: `agent-${puuid}`, name: "Sova" },
    stats: {
      ...{ score: 4_000, kills: 15, deaths: 14, assists: 5 },
      ...{ headshots: 20, bodyshots: 55, legshots: 5 },
      damage: { dealt: 3_000, received: 2_800 },
    },
    economy: { spent: { overall: 48_000, average: 2_400 } },
    ...fields,
  };
}

export interface RoundOptions {
  winner?: Color | null;
  result?: string | null;
  /** Kazananın rolü; API bunu her zaman göndermez. */
  role?: "Attack" | "Defense" | null;
  plant?: { by: string; site?: string; atMs?: number };
  defuse?: { by: string; atMs: number };
  /** Takımın her oyuncusunun ekipman değeri. */
  loadout?: Partial<Record<Color, number>>;
  /** [vuran, vurulan, hasar] */
  damage?: [from: string, to: string, damage: number][];
}

export function rawRound(options: RoundOptions = {}) {
  const { winner = "Red", result = "Elimination", role = null, plant, defuse, damage = [] } = options;
  return {
    result,
    ceremony: "CeremonyDefault",
    winning_team: winner,
    winning_team_role: role,
    plant: plant
      ? { round_time_in_ms: plant.atMs ?? 45_000, site: plant.site ?? "A", player: actor(plant.by) }
      : null,
    defuse: defuse ? { round_time_in_ms: defuse.atMs, player: actor(defuse.by) } : null,
    stats: [...RED, ...BLUE].map((puuid) => ({
      player: actor(puuid),
      economy: { loadout_value: options.loadout?.[colorOf(puuid)] ?? 4_200, remaining: 1_000 },
      damage_events: damage
        .filter(([from]) => from === puuid)
        .map(([, to, amount]) => ({ player: actor(to), damage: amount })),
    })),
  };
}

export const rawKill = (
  round: number,
  timeMs: number,
  killer: string,
  victim: string,
  assistants: string[] = []
) => ({
  round,
  time_in_round_in_ms: timeMs,
  time_in_match_in_ms: round * 100_000 + timeMs,
  killer: actor(killer),
  victim: actor(victim),
  assistants: assistants.map(actor),
  weapon: { id: "w1", name: "Vandal" as string | null, type: "Weapon" },
});

/** Spike patlaması: ölen kendi katili görünür. */
export const rawSpikeDeath = (round: number, timeMs: number, victim: string) => ({
  ...rawKill(round, timeMs, victim, victim),
  weapon: { id: "", name: null, type: "Bomb" },
});

export interface MatchOptions {
  rounds?: ReturnType<typeof rawRound>[];
  kills?: ReturnType<typeof rawKill>[];
  players?: ReturnType<typeof rawPlayer>[];
  metadata?: Record<string, unknown>;
  /** [Red, Blue]; yazılmazsa roundlardan sayılır. */
  score?: [number, number];
  /** Yazılmazsa skoru yüksek olan. */
  winner?: Color | null;
}

export function rawMatch(options: MatchOptions = {}) {
  const { rounds = [], kills = [], metadata } = options;
  const wins = (color: Color) =>
    rounds.filter((r) => r.winning_team === color && r.result !== "Surrendered").length;
  const [red, blue] = options.score ?? [wins("Red"), wins("Blue")];
  const leader = red > blue ? "Red" : blue > red ? "Blue" : null;
  const winner = options.winner === undefined ? leader : options.winner;
  const team = (color: Color, name: string, tag: string, won: number, lost: number) => ({
    team_id: color,
    rounds: { won, lost },
    won: winner === color,
    premier_roster: { id: `roster-${color}`, name, tag, members: [] },
  });
  return {
    metadata: {
      match_id: "mac-1",
      map: { id: "map-1", name: "Haven" },
      started_at: "2026-11-15T18:30:00.000Z",
      is_completed: true,
      season: { id: "s1", short: "e11a6" },
      queue: { id: "premier", name: "Premier", mode_type: "Standard" },
      ...metadata,
    },
    players: options.players ?? [...RED, ...BLUE].map((p) => rawPlayer(p)),
    teams: [team("Red", "Kızılırmak", "KZL", red, blue), team("Blue", "Yeşilırmak", "YSL", blue, red)],
    rounds,
    kills,
  };
}
