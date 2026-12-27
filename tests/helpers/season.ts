// Her oranı ortalamada olan takımın maçlarını rastgele üretir.
//
// Önce round'un sonucu alım türüne göre çekilir, sonra ilk kill ve plant sonuca
// koşullu olarak dağıtılır (Bayes). Böylece her oranın uzun vadeli değeri
// benchmarks.ts'teki tipik değere eşittir; görülen her bulgu yanlış alarmdır.
import { PLAYER_TYPICAL, ROLE_TYPICAL } from "@/lib/analysis/benchmarks";
import { ROLES, type BuyType, type Match, type PlayerMatchStats, type Role, type RoundRecord, type Side, type Team } from "@/lib/domain/types";
import { DEFAULT_MAP_POOL, siteCount } from "@/lib/domain/game";
import { match, playerStats, round } from "./match";
import { binomial, chance, pickOne, type Random } from "./random";

const OPENING = 0.69;
/** Roundların %60'ında spike kurulur: 0,60 × 0,72 / 0,50 ve 0,60 × 0,28 / 0,50. */
const PLANT_WHEN_ATTACK_WINS = 0.864;
const PLANT_WHEN_ATTACK_LOSES = 0.336;

type Economy = { weight: number; ours: BuyType; theirs: BuyType; win: number };

/** Simetrik ekonomi: full %55, force %45, rakip eco'dayken %79 civarı. */
const ECONOMY: readonly Economy[] = [
  { weight: 0.58, ours: "full", theirs: "full", win: 0.5 },
  { weight: 0.09, ours: "full", theirs: "eco", win: 0.79 },
  { weight: 0.09, ours: "eco", theirs: "full", win: 0.21 },
  { weight: 0.1, ours: "full", theirs: "force", win: 0.58 },
  { weight: 0.1, ours: "force", theirs: "full", win: 0.42 },
  { weight: 0.04, ours: "force", theirs: "force", win: 0.5 },
];

function economy(random: Random, number: number, wonPistol: boolean): Economy {
  if (number === 1 || number === 13)
    return { weight: 1, ours: "pistol", theirs: "pistol", win: 0.5 };
  if (number === 2 || number === 14)
    return wonPistol
      ? { weight: 1, ours: "full", theirs: "eco", win: 0.8 }
      : { weight: 1, ours: "eco", theirs: "full", win: 0.2 };
  let left = random();
  return ECONOMY.find((e) => (left -= e.weight) < 0) ?? ECONOMY[0];
}

/** Rolünün ortalamasında oynayan oyuncu; kimliği rolünün adıdır. */
function averagePlayer(random: Random, role: Role, rounds: number): PlayerMatchStats {
  const typical = ROLE_TYPICAL[role];
  const deaths = binomial(random, rounds, 0.68);
  return playerStats(role, {
    deaths,
    kastPct: (binomial(random, rounds, PLAYER_TYPICAL.kast / 100) / rounds) * 100,
    firstKills: binomial(random, rounds, typical.firstKill),
    firstDeaths: Math.min(deaths, binomial(random, rounds, typical.firstDeath)),
    tradedDeaths: binomial(random, deaths, PLAYER_TYPICAL.traded),
  });
}

export const AVERAGE_TEAM: Team = {
  id: "t1",
  name: "Ortalama",
  kind: "own",
  players: ROLES.map((role) => ({ id: role, name: `Oyuncu ${role}`, role, agentPool: [] })),
};

function averageMatch(random: Random): Match {
  const map = pickOne(random, DEFAULT_MAP_POOL);
  const sites = ["A", "B", "C"].slice(0, siteCount(map)!);
  const starts: Side = chance(random, 0.5) ? "attack" : "defense";
  const rounds: RoundRecord[] = [];
  const score = [0, 0];
  while (Math.max(...score) < 13 || Math.abs(score[0] - score[1]) < 2) {
    const number = rounds.length + 1;
    const switched = number <= 24 ? number > 12 : number % 2 === 0;
    const side: Side = (starts === "attack") === switched ? "defense" : "attack";
    const { ours, theirs, win } = economy(random, number, rounds.at(-1)?.won ?? false);
    const won = chance(random, win);
    const attackWon = (side === "attack") === won;
    const planted = chance(random, attackWon ? PLANT_WHEN_ATTACK_WINS : PLANT_WHEN_ATTACK_LOSES);
    score[won ? 0 : 1] += 1;
    rounds.push(
      round(number, {
        side,
        won,
        ourBuy: ours,
        theirBuy: theirs,
        firstKillByUs: chance(random, won ? OPENING : 1 - OPENING),
        plantedBy: planted ? (side === "attack" ? "us" : "them") : undefined,
        site: planted ? pickOne(random, sites) : undefined,
      })
    );
  }
  return match({
    map,
    rounds,
    playerStats: ROLES.map((role) => averagePlayer(random, role, rounds.length)),
  });
}

export const averageSeason = (random: Random, matches: number): Match[] =>
  Array.from({ length: matches }, () => averageMatch(random));
