// ─── Demo verisi ───────────────────────────────────────────────────────────
// Platformu boş ekranla değil, gerçekçi bir senaryoyla tanıtır. Veriye bilinçli
// zayıflıklar gömülüdür (kötü pistol, tek site'a bağımlı Ascent saldırısı,
// çöken savunma yarıları, düşük trade verimi, rol-uyumsuz oyuncu profilleri) —
// teşhis motorunun ne ürettiğini görmek için "Demo verisini yükle" yeterli.
// Ayrıca scouting modülü için bir demo rakip (Void Reapers) ve maçları üretilir.

import { DB, Match, Player, PlayerMatchStats, RoundRecord, Team } from "./types";

// Deterministik RNG — her seed çağrısı aynı veriyi üretir
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Profil: [killShare, deathPerRound, hs, kast, tradedPct, utilDmgPerRound]
type Profile = [number, number, number, number, number, number];

interface RosterSpec {
  team: Team;
  profiles: Record<string, Profile>;
  fkWeights: [string, number][];
  fdWeights: [string, number][];
}

interface Scenario {
  map: string;
  opponent: string;
  daysAgo: number;
  attackWinP: number;
  defenseWinP: number;
  pistolWinP: number;
  siteBias: Record<string, number>; // attack site tercihi
  agents: Record<string, string>;
}

// ── Kendi takımımız: Anka Esports ──
const PLAYERS: Player[] = [
  { id: "p1", name: "Kaan", tag: "TR1", role: "duelist", agentPool: ["Jett", "Raze"] },
  { id: "p2", name: "Deren", tag: "SOVA", role: "initiator", agentPool: ["Sova", "Fade"] },
  { id: "p3", name: "Mert", tag: "SMK", role: "controller", agentPool: ["Omen", "Astra"] },
  { id: "p4", name: "Ezgi", tag: "KJ", role: "sentinel", agentPool: ["Killjoy", "Cypher"] },
  { id: "p5", name: "Baran", tag: "KAYO", role: "flex", agentPool: ["KAY/O", "Skye", "Viper"] },
];

const ANKA: RosterSpec = {
  team: {
    id: "team-demo",
    name: "Anka Esports",
    tag: "ANKA",
    region: "EU",
    division: 14,
    kind: "own",
    players: PLAYERS,
  },
  profiles: {
    p1: [0.26, 0.72, 27, 69, 0.3, 6],   // Kaan: eller iyi, çok ölüyor
    p2: [0.22, 0.6, 22, 75, 0.36, 34],  // Deren: sağlam initiator
    p3: [0.15, 0.62, 15, 57, 0.2, 28],  // Mert: düşük KAST + takassız ölümler
    p4: [0.19, 0.68, 19, 65, 0.24, 18], // Ezgi: sentinel ama fazla önde
    p5: [0.18, 0.58, 14, 72, 0.34, 26], // Baran: bilgi iyi, mekanik zayıf
  },
  // Kaan entry (doğru), Ezgi sentinel ama fazla agresif (yanlış)
  fkWeights: [["p1", 0.38], ["p2", 0.18], ["p4", 0.2], ["p5", 0.14], ["p3", 0.1]],
  fdWeights: [["p1", 0.3], ["p4", 0.28], ["p3", 0.18], ["p2", 0.12], ["p5", 0.12]],
};

const ANKA_SCENARIOS: Scenario[] = [
  { map: "Ascent", opponent: "Void Reapers", daysAgo: 2,  attackWinP: 0.52, defenseWinP: 0.5,  pistolWinP: 0.25, siteBias: { A: 0.74, B: 0.26 }, agents: { p1: "Jett", p2: "Sova", p3: "Omen", p4: "Killjoy", p5: "KAY/O" } },
  { map: "Bind",   opponent: "Iron Wolves",  daysAgo: 4,  attackWinP: 0.55, defenseWinP: 0.28, pistolWinP: 0.25, siteBias: { A: 0.55, B: 0.45 }, agents: { p1: "Raze", p2: "Fade", p3: "Omen", p4: "Cypher", p5: "Viper" } },
  { map: "Haven",  opponent: "Crimson Five", daysAgo: 6,  attackWinP: 0.5,  defenseWinP: 0.52, pistolWinP: 0.5,  siteBias: { A: 0.42, B: 0.2, C: 0.38 }, agents: { p1: "Jett", p2: "Sova", p3: "Omen", p4: "Killjoy", p5: "KAY/O" } },
  { map: "Ascent", opponent: "Night Owls",   daysAgo: 9,  attackWinP: 0.48, defenseWinP: 0.55, pistolWinP: 0.25, siteBias: { A: 0.7, B: 0.3 },  agents: { p1: "Jett", p2: "Sova", p3: "Astra", p4: "Killjoy", p5: "KAY/O" } },
  { map: "Split",  opponent: "Ghost Unit",   daysAgo: 11, attackWinP: 0.42, defenseWinP: 0.58, pistolWinP: 0.75, siteBias: { A: 0.5, B: 0.5 },  agents: { p1: "Raze", p2: "Fade", p3: "Omen", p4: "Cypher", p5: "Skye" } },
  { map: "Bind",   opponent: "Sentinel Peak",daysAgo: 13, attackWinP: 0.58, defenseWinP: 0.3,  pistolWinP: 0.25, siteBias: { A: 0.6, B: 0.4 },  agents: { p1: "Raze", p2: "Fade", p3: "Omen", p4: "Cypher", p5: "Viper" } },
  { map: "Haven",  opponent: "Void Reapers", daysAgo: 16, attackWinP: 0.53, defenseWinP: 0.5,  pistolWinP: 0.5,  siteBias: { A: 0.45, B: 0.15, C: 0.4 }, agents: { p1: "Jett", p2: "Sova", p3: "Omen", p4: "Killjoy", p5: "KAY/O" } },
  { map: "Ascent", opponent: "Iron Wolves",  daysAgo: 18, attackWinP: 0.5,  defenseWinP: 0.52, pistolWinP: 0.25, siteBias: { A: 0.68, B: 0.32 }, agents: { p1: "Jett", p2: "Sova", p3: "Omen", p4: "Killjoy", p5: "KAY/O" } },
];

// ── Demo rakip: Void Reapers (bir sonraki hafta rakibiniz olsun) ──
// Profil: Ascent canavarı, Bind'de kötü, Haven saldırısı A'ya kilitli,
// pistolleri iyi ama trade düzenleri zayıf.
const VOID_PLAYERS: Player[] = [
  { id: "v1", name: "Vex", role: "duelist", agentPool: ["Jett"] },
  { id: "v2", name: "Nyx", role: "initiator", agentPool: ["Fade"] },
  { id: "v3", name: "Orion", role: "controller", agentPool: ["Omen"] },
  { id: "v4", name: "Sable", role: "sentinel", agentPool: ["Cypher"] },
  { id: "v5", name: "Rook", role: "flex", agentPool: ["Skye"] },
];

const VOID: RosterSpec = {
  team: {
    id: "team-void",
    name: "Void Reapers",
    tag: "VOID",
    region: "EU",
    division: 14,
    kind: "opponent",
    players: VOID_PLAYERS,
  },
  profiles: {
    v1: [0.28, 0.7, 26, 68, 0.22, 8],
    v2: [0.2, 0.62, 21, 71, 0.26, 30],
    v3: [0.16, 0.6, 17, 64, 0.2, 26],
    v4: [0.18, 0.6, 20, 67, 0.22, 16],
    v5: [0.18, 0.62, 16, 66, 0.24, 24],
  },
  fkWeights: [["v1", 0.42], ["v2", 0.2], ["v5", 0.16], ["v4", 0.12], ["v3", 0.1]],
  fdWeights: [["v1", 0.32], ["v2", 0.2], ["v5", 0.18], ["v3", 0.16], ["v4", 0.14]],
};

const VOID_SCENARIOS: Scenario[] = [
  { map: "Ascent", opponent: "Anka Esports",  daysAgo: 2,  attackWinP: 0.58, defenseWinP: 0.6,  pistolWinP: 0.75, siteBias: { A: 0.5, B: 0.5 },  agents: { v1: "Jett", v2: "Fade", v3: "Omen", v4: "Cypher", v5: "Skye" } },
  { map: "Ascent", opponent: "Ghost Unit",    daysAgo: 5,  attackWinP: 0.6,  defenseWinP: 0.58, pistolWinP: 0.75, siteBias: { A: 0.55, B: 0.45 }, agents: { v1: "Jett", v2: "Fade", v3: "Omen", v4: "Cypher", v5: "Skye" } },
  { map: "Bind",   opponent: "Iron Wolves",   daysAgo: 8,  attackWinP: 0.38, defenseWinP: 0.34, pistolWinP: 0.5,  siteBias: { A: 0.5, B: 0.5 },  agents: { v1: "Raze", v2: "Fade", v3: "Omen", v4: "Cypher", v5: "Viper" } },
  { map: "Haven",  opponent: "Crimson Five",  daysAgo: 12, attackWinP: 0.5,  defenseWinP: 0.35, pistolWinP: 0.5,  siteBias: { A: 0.72, B: 0.1, C: 0.18 }, agents: { v1: "Jett", v2: "Fade", v3: "Omen", v4: "Cypher", v5: "Skye" } },
  { map: "Haven",  opponent: "Anka Esports",  daysAgo: 16, attackWinP: 0.48, defenseWinP: 0.38, pistolWinP: 0.75, siteBias: { A: 0.68, B: 0.12, C: 0.2 }, agents: { v1: "Jett", v2: "Fade", v3: "Omen", v4: "Cypher", v5: "Skye" } },
];

function pickWeighted(rand: () => number, weights: [string, number][]): string {
  const r = rand();
  let acc = 0;
  for (const [id, w] of weights) {
    acc += w;
    if (r <= acc) return id;
  }
  return weights[weights.length - 1][0];
}

function buildMatch(
  sc: Scenario,
  idx: number,
  rand: () => number,
  spec: RosterSpec,
  idPrefix: string,
  tradeScale = 1
): Match {
  const { team, profiles, fkWeights, fdWeights } = spec;
  const roster = team.players;
  const startAttack = idx % 2 === 0;
  const rounds: RoundRecord[] = [];
  let us = 0, them = 0;
  let lostStreak = 0;

  for (let n = 1; us < 13 && them < 13 && n <= 24; n++) {
    const firstHalf = n <= 12;
    const side = (firstHalf ? startAttack : !startAttack) ? "attack" : "defense";
    const isPistol = n === 1 || n === 13;

    const ourBuy = isPistol
      ? ("pistol" as const)
      : lostStreak >= 2
        ? ("eco" as const)
        : lostStreak === 1 && rand() < 0.35
          ? ("force" as const)
          : ("full" as const);

    let winP = isPistol
      ? sc.pistolWinP
      : side === "attack"
        ? sc.attackWinP
        : sc.defenseWinP;
    if (ourBuy === "eco") winP *= 0.35;
    if (ourBuy === "force") winP *= 0.55;

    const won = rand() < winP;

    // Plant kurgusu: post-plant dönüşümü zayıf (~%45-50) olacak şekilde
    let plantedBy: "us" | "them" | undefined;
    let site: string | undefined;
    if (side === "attack") {
      const planted = won ? rand() < 0.72 : rand() < 0.62;
      if (planted) plantedBy = "us";
      const r = rand();
      let acc = 0;
      for (const [s, w] of Object.entries(sc.siteBias)) {
        acc += w;
        if (r <= acc) { site = s; break; }
      }
    } else {
      const theyPlanted = won ? rand() < 0.22 : rand() < 0.85;
      if (theyPlanted) {
        plantedBy = "them";
        site = Object.keys(sc.siteBias)[Math.floor(rand() * Object.keys(sc.siteBias).length)];
      }
    }

    // FK: kazanılan roundda %58, kaybedilende %32 ihtimalle bizde
    const firstKillByUs = rand() < (won ? 0.58 : 0.32);

    rounds.push({
      number: n,
      side,
      won,
      ourBuy,
      site,
      plantedBy,
      winMethod: won
        ? plantedBy === "us" ? "detonation" : "elimination"
        : plantedBy === "them" ? "detonation" : "elimination",
      firstKillByUs,
      firstKillPlayerId: firstKillByUs ? pickWeighted(rand, fkWeights) : undefined,
      firstDeathPlayerId: !firstKillByUs ? pickWeighted(rand, fdWeights) : undefined,
    });

    if (won) { us += 1; lostStreak = 0; }
    else { them += 1; lostStreak += 1; }
  }

  const totalRounds = rounds.length;

  // Oyuncu istatistikleri: round kayıtlarıyla tutarlı FK/FD + rol profilleri
  const fkCount: Record<string, number> = {};
  const fdCount: Record<string, number> = {};
  for (const r of rounds) {
    if (r.firstKillPlayerId) fkCount[r.firstKillPlayerId] = (fkCount[r.firstKillPlayerId] ?? 0) + 1;
    if (r.firstDeathPlayerId) fdCount[r.firstDeathPlayerId] = (fdCount[r.firstDeathPlayerId] ?? 0) + 1;
  }

  const teamKills = Math.round(totalRounds * (3.1 + rand() * 0.5));
  const playerStats: PlayerMatchStats[] = roster.map((p) => {
    const [kShare, dpr, hsBase, kastBase, tradedPct, utilPr] = profiles[p.id];
    const kills = Math.max(2, Math.round(teamKills * kShare + (rand() - 0.5) * 4));
    const deaths = Math.max(3, Math.round(totalRounds * dpr + (rand() - 0.5) * 4));
    const assists = Math.round(kills * (p.role === "initiator" || p.role === "controller" ? 0.9 : 0.4) + rand() * 3);
    const adr = Math.round(55 + (kills / totalRounds) * 105 + (rand() - 0.5) * 18);
    const mk = kills > totalRounds * 0.9 ? 2 : kills > totalRounds * 0.7 ? 1 : rand() < 0.3 ? 1 : 0;
    return {
      playerId: p.id,
      agent: sc.agents[p.id],
      role: p.role,
      kills,
      deaths,
      assists,
      acs: Math.round(adr * 1.4 + (rand() - 0.5) * 20),
      adr,
      hsPct: Math.round((hsBase + (rand() - 0.5) * 6) * 10) / 10,
      kastPct: Math.round((kastBase + (rand() - 0.5) * 8) * 10) / 10,
      firstKills: fkCount[p.id] ?? 0,
      firstDeaths: fdCount[p.id] ?? 0,
      tradedDeaths: Math.round(deaths * (tradedPct + (rand() - 0.5) * 0.08) * tradeScale),
      tradeKills: Math.round(kills * 0.2 + rand() * 2),
      clutchAttempts: rand() < 0.6 ? 1 : rand() < 0.3 ? 2 : 0,
      clutchWins: 0,
      multikills: { k3: mk, k4: rand() < 0.12 ? 1 : 0, k5: 0 },
      plants: p.role === "duelist" ? 1 : Math.round(rand() * 3),
      defuses: p.role === "sentinel" ? Math.round(rand() * 2) : 0,
      utilDamage: Math.round(totalRounds * utilPr * (0.8 + rand() * 0.4)),
      creditsSpent: Math.round(totalRounds * (3200 + rand() * 500)),
    };
  });
  // clutch kazanımları: 2. ve 5. oyuncular arada kazanır
  for (const ps of playerStats)
    if ((ps.playerId.endsWith("2") || ps.playerId.endsWith("5")) && (ps.clutchAttempts ?? 0) > 0 && rand() < 0.4)
      ps.clutchWins = 1;

  const date = new Date(Date.now() - sc.daysAgo * 24 * 3600 * 1000).toISOString();

  return {
    id: `${idPrefix}-${idx + 1}`,
    teamId: team.id,
    source: "manual",
    date,
    map: sc.map,
    opponent: sc.opponent,
    matchType: "premier",
    roundsWon: us,
    roundsLost: them,
    result: us > them ? "win" : us < them ? "loss" : "draw",
    startedSide: idx % 2 === 0 ? "attack" : "defense",
    rounds,
    playerStats,
    notes: "Demo verisi",
  };
}

export function buildSeedDB(): DB {
  const rand = mulberry32(42);
  const matches = [
    ...ANKA_SCENARIOS.map((sc, i) => buildMatch(sc, i, rand, ANKA, "demo")),
    ...VOID_SCENARIOS.map((sc, i) => buildMatch(sc, i, rand, VOID, "void")),
  ];

  // VOD tagging örneği: ilk maça birkaç etiketli not
  matches[0].vodNotes = [
    { id: "vn-demo-1", timeSec: 312, roundNo: 3, tag: "trade", note: "Mert A main'de yalnız öldü, takas mesafesinde kimse yok — ikili sistem ihlali." },
    { id: "vn-demo-2", timeSec: 1105, roundNo: 9, tag: "retake", note: "B retake'te tek tek giriş: önce Kaan, 5 sn sonra Deren. Toplanma noktası belirlenmeli." },
    { id: "vn-demo-3", timeSec: 1840, roundNo: 14, tag: "pistol", note: "İkinci pistol: 5 kişi A'ya kuru rush, utility kullanılmadı. Pistol planı yok." },
  ];

  return { teams: [ANKA.team, VOID.team], matches };
}
