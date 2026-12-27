// Örnek takım: uygulamayı gerçek veri girmeden denemek için.
//
// Hazır istatistik yazılmaz; roundlar kill kill canlandırılır ve gerçek maçlarla
// aynı hesaplamalardan geçer. Takıma bilerek zayıflıklar verildi (pistol, takas,
// Bind savunması, Sunset'te tek bölge, fazla öne çıkan Sentinel), böylece
// teşhisin ne bulduğu görülebilir. Bütün adlar uydurmadır.
import { siteCount } from "../domain/game";
import { resultOf, type BuyType, type Match, type Player, type RoundRecord, type Side, type Team } from "../domain/types";
import { deriveStats, openingKill, type Kill, type TimelineRound } from "../analysis/timeline";
import { matchNotes, OPPONENT, OWN_TEAM, type Fixture, type Skill, type Squad } from "./squads";

export const DEMO_TEAM_ID = "demo-poyraz";
const DEMO_PREFIX = "demo-";

export const isDemoTeam = (id: string): boolean => id.startsWith(DEMO_PREFIX);

const SEED = 682;

/** Aynı tohum hep aynı maçları üretir. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Random = () => number;

function pick<T>(random: Random, items: readonly T[], weight: (item: T) => number): T {
  const total = items.reduce((sum, i) => sum + weight(i), 0);
  let r = random() * total;
  for (const item of items) {
    r -= weight(item);
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

const between = (random: Random, lo: number, hi: number) => lo + random() * (hi - lo);

const ENEMY: Skill = { kill: 1, death: 1, firstKill: 1, firstDeath: 1, assist: 1, headshot: 22 };
const ENEMIES = ["e1", "e2", "e3", "e4", "e5"];

interface SimRound extends TimelineRound {
  record: RoundRecord;
}

export function buildDemo(now: Date, seed = SEED): { teams: Team[]; matches: Match[] } {
  const random = randomFrom(seed);
  const squads = [OWN_TEAM, OPPONENT];
  return {
    teams: squads.map(toTeam),
    matches: squads.flatMap((squad) =>
      squad.fixtures.map((f, i) => playMatch(random, squad, f, i, now))
    ),
  };
}

const teamId = (squad: Squad) => DEMO_PREFIX + squad.slug;

const toTeam = (squad: Squad): Team => ({
  id: teamId(squad),
  kind: squad.kind,
  name: squad.name,
  tag: squad.tag,
  division: squad.division,
  players: squad.players.map(
    (p): Player => ({
      id: DEMO_PREFIX + p.id,
      name: p.name,
      tag: p.tag,
      role: p.role,
      agentPool: p.agents,
    })
  ),
});

function playMatch(random: Random, squad: Squad, fixture: Fixture, index: number, now: Date): Match {
  const startedSide: Side = index % 2 === 0 ? "attack" : "defense";
  const sides: [Side, Side] =
    startedSide === "attack" ? ["attack", "defense"] : ["defense", "attack"];
  const rounds: SimRound[] = [];
  const score = { us: 0, them: 0 };
  const streak = { us: 0, them: 0 }; // art arda kaybedilen round

  const finished = () => {
    const { us, them } = score;
    return Math.max(us, them) >= 13 && Math.abs(us - them) >= 2;
  };
  while (!finished() && rounds.length < 40) {
    const number = rounds.length + 1;
    const side = number <= 12 ? sides[0] : number <= 24 ? sides[1] : sides[number % 2 === 1 ? 0 : 1];
    if (number === 13) streak.us = streak.them = 0;
    const round = playRound(random, squad, fixture, number, side, buyFor(random, number, streak.us), buyFor(random, number, streak.them));
    rounds.push(round);
    const won = round.record.won;
    score[won ? "us" : "them"] += 1;
    streak.us = won ? 0 : streak.us + 1;
    streak.them = won ? streak.them + 1 : 0;
  }

  const played = new Date(now);
  played.setDate(played.getDate() - fixture.daysAgo);
  played.setHours(20 + (fixture.second ? 1 : 0), 10, 0, 0);

  return {
    id: `${teamId(squad)}-m${index + 1}`,
    teamId: teamId(squad),
    source: "demo",
    date: played.toISOString(),
    seq: fixture.second ? 1 : 0,
    map: fixture.map,
    opponent: fixture.opponent,
    matchType: "premier",
    roundsWon: score.us,
    roundsLost: score.them,
    result: resultOf(score.us, score.them),
    startedSide,
    rounds: rounds.map((r) => r.record),
    playerStats: statsFor(random, squad, index, rounds),
    vodNotes: squad.kind === "own" && index === 0 ? matchNotes : undefined,
  };
}

function buyFor(random: Random, number: number, lost: number): BuyType {
  if (number === 1 || number === 13) return "pistol";
  if (number > 24 || lost === 0) return "full";
  if (number === 2 || number === 14) return random() < 0.55 ? "eco" : "force";
  if (lost % 3 === 0) return "eco";
  return random() < 0.25 ? "force" : "full";
}

const STRENGTH: Record<BuyType, number> = { pistol: 0, eco: -0.34, force: -0.17, full: 0 };

function playRound(
  random: Random,
  squad: Squad,
  fixture: Fixture,
  number: number,
  side: Side,
  ourBuy: BuyType,
  theirBuy: BuyType
): SimRound {
  const base = ourBuy === "pistol" ? squad.pistol : fixture[side];
  const chance = Math.min(0.95, Math.max(0.05, base + STRENGTH[ourBuy] - STRENGTH[theirBuy]));
  const won = random() < chance;

  const attackersWon = (side === "attack") === won;
  const planted = random() < (attackersWon ? 0.78 : 0.42);
  const kills = playKills(random, squad, won, planted, attackersWon);
  const loserAlive = 5 - new Set(kills.filter((k) => (k.victim.startsWith("e") ? won : !won)).map((k) => k.victim)).size;

  // Kurulan spike'ı savunma ancak çözerek kazanır; rakibi elemek yetmez
  const ended =
    planted && !attackersWon ? "defuse" : loserAlive === 0 ? "elimination" : planted ? "detonation" : "time";
  // Spike, elenen taraf tükenmeden önce kurulmuş olmalı
  const lastKill = kills.at(-1)?.timeMs ?? 0;
  const plantMs = Math.min(between(random, 42_000, 78_000), loserAlive === 0 ? lastKill - 500 : Infinity);
  const endMs =
    ended === "detonation"
      ? plantMs + 45_000
      : ended === "defuse"
        ? Math.max(plantMs + between(random, 12_000, 38_000), lastKill + 4_000)
        : undefined;

  const sites = ["A", "B", "C"].slice(0, siteCount(fixture.map) ?? 2);
  const weights = side === "attack" ? fixture.sites : undefined;
  const site = planted ? pick(random, sites, (s) => weights?.[s] ?? 1) : undefined;

  const teamOf = new Map([
    ...squad.players.map((p) => [p.id, "us"] as const),
    ...ENEMIES.map((e) => [e, "them"] as const),
  ]);
  const opening = openingKill(kills, teamOf);
  const openedByUs = opening ? teamOf.get(opening.killer) === "us" : undefined;
  return {
    winner: won ? "us" : "them",
    kills,
    endMs,
    record: {
      number,
      side,
      won,
      ourBuy,
      theirBuy,
      site,
      plantedBy: planted ? (side === "attack" ? "us" : "them") : undefined,
      winMethod: ended,
      firstKillByUs: openedByUs,
      firstKillPlayerId: openedByUs ? DEMO_PREFIX + opening!.killer : undefined,
      firstDeathPlayerId: openedByUs === false ? DEMO_PREFIX + opening!.victim : undefined,
    },
  };
}

/** Kazananı belli bir roundun çatışmalarını sırayla canlandırır. */
function playKills(
  random: Random,
  squad: Squad,
  won: boolean,
  planted: boolean,
  attackersWon: boolean
): Kill[] {
  const alive = { us: squad.players.map((p) => p.id), them: [...ENEMIES] };
  const skill = (id: string): Skill => squad.players.find((p) => p.id === id)?.skill ?? ENEMY;
  const winner = won ? "us" : "them";
  const loser = won ? "them" : "us";
  const kills: Kill[] = [];
  let time = between(random, 12_000, 38_000);
  // Kaybeden tarafın kaç oyuncusu hayatta kalabilir (süre, patlama ya da çözme)
  const survivors = planted && random() < 0.35 ? 1 + Math.floor(random() * 2) : !attackersWon && random() < 0.12 ? 1 : 0;

  let nextSide: "us" | "them" = random() < (won ? squad.opening.whenWon : squad.opening.whenLost) ? "us" : "them";
  while (alive[loser].length > survivors) {
    // Kazanan tarafta en az bir kişi kalmalı
    if (nextSide === loser && alive[winner].length === 1) nextSide = winner;
    const victims = nextSide === "us" ? alive.them : alive.us;
    const killers = alive[nextSide];
    const first = kills.length === 0;
    const killer = pick(random, killers, (id) => (first ? skill(id).firstKill : skill(id).kill));
    const victim = pick(random, victims, (id) => (first ? skill(id).firstDeath : skill(id).death));
    const mates = killers.filter((id) => id !== killer);
    const assistants =
      mates.length > 0 && random() < 0.42 ? [pick(random, mates, (id) => skill(id).assist)] : [];
    kills.push({ timeMs: Math.round(time), killer, victim, assistants });
    victims.splice(victims.indexOf(victim), 1);

    // Takas: ölenin takımı birkaç saniye içinde karşılık verir mi?
    const victimSide = nextSide === "us" ? "them" : "us";
    const tradeChance = victimSide === "us" ? squad.trade * skill(victim).tradable! : 0.3;
    if (alive[victimSide].length > 0 && !(victimSide === loser && alive[winner].length === 1) && random() < tradeChance) {
      time += between(random, 700, 3_600);
      const avenger = pick(random, alive[victimSide], (id) => skill(id).kill);
      kills.push({ timeMs: Math.round(time), killer: avenger, victim: killer, assistants: [] });
      killers.splice(killers.indexOf(killer), 1);
    }
    time += between(random, 5_200, 14_000);
    nextSide = random() < 0.7 ? winner : loser;
  }
  return kills;
}

function statsFor(random: Random, squad: Squad, index: number, rounds: readonly SimRound[]) {
  const derived = deriveStats(
    [
      ...squad.players.map((p) => ({ id: p.id, team: "us" })),
      ...ENEMIES.map((id) => ({ id, team: "them" })),
    ],
    rounds
  );
  const all = rounds.flatMap((r) => r.kills);
  return squad.players.map((p) => {
    const d = derived.get(p.id)!;
    const kills = all.filter((k) => k.killer === p.id).length;
    const deaths = all.filter((k) => k.victim === p.id).length;
    const assists = all.filter((k) => k.assistants.includes(p.id)).length;
    const damage = kills * between(random, 138, 152) + assists * 45 + deaths * 22;
    const score = damage + kills * 78 + assists * 25;
    const perRound = (v: number) => Math.round((v / rounds.length) * 10) / 10;
    return {
      playerId: DEMO_PREFIX + p.id,
      agent: p.agents[index % p.agents.length],
      kills,
      deaths,
      assists,
      acs: Math.round(score / rounds.length),
      adr: perRound(damage),
      hsPct: Math.round((p.skill.headshot + between(random, -4, 4)) * 10) / 10,
      kastPct: perRound(d.kastRounds * 100),
      firstKills: d.firstKills,
      firstDeaths: d.firstDeaths,
      tradedDeaths: d.tradedDeaths,
      tradeKills: d.tradeKills,
      clutchAttempts: d.clutchAttempts,
      clutchWins: d.clutchWins,
      clutchExpected: Math.round(d.clutchExpected * 100) / 100,
      multikills: d.multikills,
      creditsSpent: Math.round(rounds.length * between(random, 2_700, 3_300)),
    };
  });
}
