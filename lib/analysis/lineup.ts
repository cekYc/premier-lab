// Rol uyumu ve dizilim önerisi.
//
// Her oyuncunun istatistik profili rol beklentileriyle karşılaştırılır (0-100),
// sonra beş role beş oyuncu, toplam uyum en yüksek olacak şekilde dağıtılır.
import { agentRole } from "../domain/game";
import { ROLES, type AgentRole, type Match, type Role } from "../domain/types";
import { ROLE_TYPICAL } from "./benchmarks";
import { aimScore, type PlayerMetrics } from "./player-metrics";
import { scale } from "./stats";

const COMPONENTS = {
  opening: "sık ilk kill",
  duel: "açılış düellosu kazanma",
  aim: "nişan",
  impact: "yüksek ACS",
  assists: "asist üretimi",
  kast: "round katkısı",
  decisions: "karar kalitesi",
  safety: "erken ölmeme",
  clutch: "clutch",
} as const;
type Component = keyof typeof COMPONENTS;

/** Rolün neye önem verdiği; her satırın toplamı 1'dir. */
const WEIGHTS: Record<AgentRole, Partial<Record<Component, number>>> = {
  duelist: { opening: 0.3, aim: 0.25, duel: 0.2, impact: 0.15, kast: 0.1 },
  initiator: { assists: 0.35, decisions: 0.25, kast: 0.25, safety: 0.15 },
  controller: { safety: 0.3, decisions: 0.25, kast: 0.25, assists: 0.2 },
  sentinel: { safety: 0.35, decisions: 0.25, clutch: 0.2, kast: 0.2 },
};

const CORE_ROLES = Object.keys(WEIGHTS) as AgentRole[];
/** Bu kadar maçı olmayan oyuncu için öneri yapılmaz. */
export const MIN_LINEUP_MATCHES = 3;
const MIN_CLUTCHES = 15;
const MIN_DUELS = 8;
const MIN_COVERAGE = 0.6;

export interface RoleFit {
  /** 0-100; veri yetersizse null. */
  score: number | null;
  strengths: string[];
  /** Bu roldeki ajanlarla oynadığı maç sayısı; ajanı hiç girilmediyse null. */
  experience: number | null;
}

export interface PlayerFit {
  metrics: PlayerMetrics;
  fits: Record<Role, RoleFit>;
  best: Role | null;
}

function components(m: PlayerMetrics): Record<Component, number | null> {
  const of = (v: number | null, lo: number, hi: number) => (v === null ? null : scale(v, lo, hi));
  const { firstDeath, openingDuel, clutch, clutchExpected } = m;
  return {
    opening: of(m.firstKill.value, 0.02, 0.18),
    duel: openingDuel.den >= MIN_DUELS ? of(openingDuel.value, 0.3, 0.65) : null,
    // Rolüne göre değil, herkes için aynı ölçekte: oyuncular birbiriyle yarışıyor
    aim: aimScore(m.hsPct.value, m.adr.value, m.multikillsPerMatch.value, ROLE_TYPICAL.flex),
    impact: of(m.acs.value, 130, 295),
    assists: of(m.assistsPerRound, 0.05, 0.5),
    kast: of(m.kast.value, 58, 84),
    decisions: m.decisions,
    safety: firstDeath.value === null ? null : 100 - scale(firstDeath.value, 0.02, 0.18),
    // 1: tam ortalama; 2 ve üstü tam puan
    clutch:
      clutch.den >= MIN_CLUTCHES && clutchExpected ? scale(clutch.num / clutchExpected, 0, 2) : null,
  };
}

function coreFit(values: Record<Component, number | null>, role: AgentRole): Omit<RoleFit, "experience"> {
  const known = (Object.entries(WEIGHTS[role]) as [Component, number][])
    .map(([key, weight]) => ({ key, weight, value: values[key] }))
    .filter((c): c is { key: Component; weight: number; value: number } => c.value !== null);
  const weight = known.reduce((sum, c) => sum + c.weight, 0);
  if (weight < MIN_COVERAGE) return { score: null, strengths: [] };
  return {
    score: known.reduce((sum, c) => sum + c.value * c.weight, 0) / weight,
    strengths: known
      .filter((c) => c.value >= 55)
      .sort((a, b) => b.value * b.weight - a.value * a.weight)
      .slice(0, 2)
      .map((c) => COMPONENTS[c.key]),
  };
}

export function playerFits(players: readonly PlayerMetrics[], matches: readonly Match[]): PlayerFit[] {
  return players
    .filter((p) => p.matches >= MIN_LINEUP_MATCHES)
    .map((metrics) => {
      const values = components(metrics);
      const played = matches
        .flatMap((m) =>
          m.playerStats.filter((s) => s.playerId === metrics.player.id).map((s) => agentRole(s.agent))
        )
        .filter((role) => role !== null);
      const experience = (role: AgentRole) =>
        played.length > 0 ? played.filter((r) => r === role).length : null;
      const fits = Object.fromEntries(
        CORE_ROLES.map((role) => [
          role,
          { ...coreFit(values, role), experience: experience(role) },
        ])
      ) as Record<Role, RoleFit>;
      // Flex her role girebilmektir: dört rolün ortalaması
      const scores = CORE_ROLES.map((r) => fits[r].score).filter((s): s is number => s !== null);
      fits.flex = {
        score:
          scores.length === CORE_ROLES.length
            ? scores.reduce((a, b) => a + b, 0) / scores.length
            : null,
        strengths: [],
        experience: null,
      };
      const best =
        ROLES.filter((r) => fits[r].score !== null).sort(
          (a, b) => fits[b].score! - fits[a].score!
        )[0] ?? null;
      return { metrics, fits, best };
    });
}

// ─── Dizilim ───────────────────────────────────────────────────────────────

export interface Slot {
  role: Role;
  player: PlayerFit;
  score: number;
  changed: boolean;
}

export type LineupResult =
  | { ok: true; slots: Slot[]; total: number; current: CurrentLineup; changes: number }
  | { ok: false; reason: "players" | "data"; ready: number };

export type CurrentLineup =
  | { complete: true; total: number }
  /** Kimsenin oynamadığı roller ve oynayanın istatistiği yetersiz olan roller. */
  | { complete: false; missing: AgentRole[]; unproven: AgentRole[] };

/** Küçük puan farkı için rol değiştirmeyi önermemek üzere mevcut role verilen pay. */
const KEEP_ROLE_BONUS = 4;

export function suggestLineup(players: readonly PlayerFit[]): LineupResult {
  if (players.length < ROLES.length) return { ok: false, reason: "players", ready: players.length };
  const best = assign(
    players,
    (p, role) => {
      const { score } = p.fits[role];
      return score === null
        ? null
        : score + (p.metrics.player.role === role ? KEEP_ROLE_BONUS : 0);
    }
  );
  if (!best) {
    const ready = players.filter((p) => ROLES.some((r) => p.fits[r].score !== null)).length;
    return { ok: false, reason: "data", ready };
  }
  const slots = best.map((player, i): Slot => {
    const role = ROLES[i];
    return {
      role,
      player,
      score: player.fits[role].score!,
      // Beşinci yer herkese açıktır; oraya geçmek rol değişikliği sayılmaz
      changed: role !== "flex" && player.metrics.player.role !== role,
    };
  });
  return {
    ok: true,
    slots,
    total: sumScores(slots),
    current: currentLineup(players),
    changes: slots.filter((s) => s.changed).length,
  };
}

const sumScores = (slots: readonly Slot[]) => slots.reduce((sum, s) => sum + s.score, 0);

/**
 * Bugünkü roller: dört ana role o rolü oynayanlar, beşinci yere kalanlardan biri.
 * Ana rollerden biri boşsa toplam karşılaştırılamaz, hangi rolün eksik olduğu söylenir.
 */
function currentLineup(players: readonly PlayerFit[]): CurrentLineup {
  const slots = assign(players, (p, role) => {
    if (p.fits[role].score === null) return null;
    const { player, matches } = p.metrics;
    // Aynı rolde birden fazla kişi varsa çok oynayan seçilir
    if (player.role === role) return 1_000 + matches;
    return role === "flex" ? matches : null;
  });
  if (slots)
    return { complete: true, total: slots.reduce((sum, p, i) => sum + p.fits[ROLES[i]].score!, 0) };
  const holders = (role: AgentRole) => players.filter((p) => p.metrics.player.role === role);
  return {
    complete: false,
    missing: CORE_ROLES.filter((r) => holders(r).length === 0),
    unproven: CORE_ROLES.filter(
      (r) => holders(r).length > 0 && holders(r).every((p) => p.fits[r].score === null)
    ),
  };
}

/**
 * Beş role beş farklı oyuncu atar, toplamı en büyük yapar. `value` null dönerse
 * o atama yapılamaz. Dolu roller bit maskesiyle izlenir; her kadro boyunda hızlıdır.
 */
function assign(
  players: readonly PlayerFit[],
  value: (p: PlayerFit, role: Role) => number | null
): PlayerFit[] | null {
  const full = (1 << ROLES.length) - 1;
  type State = { total: number; picks: (PlayerFit | undefined)[] };
  let states = new Map<number, State>([[0, { total: 0, picks: [] }]]);
  for (const p of players) {
    const next = new Map(states);
    for (const [mask, state] of states) {
      ROLES.forEach((role, i) => {
        const v = mask & (1 << i) ? null : value(p, role);
        if (v === null) return;
        const target = mask | (1 << i);
        const total = state.total + v;
        if (total <= (next.get(target)?.total ?? -Infinity)) return;
        const picks = [...state.picks];
        picks[i] = p;
        next.set(target, { total, picks });
      });
    }
    states = next;
  }
  return (states.get(full)?.picks as PlayerFit[] | undefined) ?? null;
}
