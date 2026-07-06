// ─── Roster & rol öneri motoru ─────────────────────────────────────────────
// Oyuncu metriklerinden rol-uyum puanı (0-100) çıkarır ve 5 slotluk dizilimi
// (duelist + initiator + controller + sentinel + flex) brute-force optimize
// eder. Aynı ilke: veri yoksa puan uydurma — eksik bileşenler ağırlıklar
// yeniden normalize edilerek atlanır, veri yetersizse uyum "null" kalır.

import { PlayerMetrics } from "./metrics";
import { Role } from "../types";

export const SLOT_ROLES: Role[] = ["duelist", "initiator", "controller", "sentinel", "flex"];

export const ROLE_TR: Record<Role, string> = {
  duelist: "Duelist",
  initiator: "Initiator",
  controller: "Controller",
  sentinel: "Sentinel",
  flex: "Flex",
};

import { AGENT_ROLES } from "../agent-roles";

const scale = (v: number, lo: number, hi: number) =>
  Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));

// Bileşen anahtarları ve Türkçe adları (gerekçe metinleri için)
const COMPONENT_TR: Record<string, string> = {
  entry: "açılış duelloları",
  fkfd: "duello dengesi",
  mech: "mekanik",
  impact: "skor etkisi",
  util: "utility hasarı",
  assists: "asist üretimi",
  kast: "round katkısı",
  sense: "oyun bilgisi",
  fdAvoid: "erken ölmeme disiplini",
  clutch: "clutch güvenilirliği",
};

type Components = Record<string, number | null>;

function extractComponents(pm: PlayerMetrics): Components {
  const assistsPR = pm.roundsPlayed > 0 ? pm.assists / pm.roundsPlayed : null;
  const fkfdRatio =
    pm.fkfd.fk + pm.fkfd.fd >= 10 && pm.fkfd.fd > 0 ? pm.fkfd.fk / pm.fkfd.fd : null;
  return {
    entry: pm.fkPerRound.value !== null ? scale(pm.fkPerRound.value, 0.02, 0.16) : null,
    fkfd: fkfdRatio !== null ? scale(fkfdRatio, 0.5, 1.5) : null,
    mech: pm.mechanics,
    impact: pm.acs.value !== null ? scale(pm.acs.value, 120, 300) : null,
    util: pm.utilDamagePerRound.value !== null ? scale(pm.utilDamagePerRound.value, 2, 40) : null,
    assists: assistsPR !== null ? scale(assistsPR, 0.05, 0.45) : null,
    kast: pm.kast.value !== null ? scale(pm.kast.value, 55, 82) : null,
    sense: pm.gameSense,
    fdAvoid: pm.fdPerRound.value !== null ? scale(0.2 - pm.fdPerRound.value, 0.02, 0.16) : null,
    clutch:
      pm.clutch.attempts >= 3 ? scale(pm.clutch.wins / pm.clutch.attempts, 0, 0.5) : null,
  };
}

// Rol başına bileşen ağırlıkları (toplam 1). Rol beklentileri farklıdır —
// duelist'te entry, sentinel'de disiplin konuşur; aynı kefe yok.
const ROLE_WEIGHTS: Record<Exclude<Role, "flex">, Record<string, number>> = {
  duelist:    { entry: 0.3, mech: 0.25, fkfd: 0.2, impact: 0.15, kast: 0.1 },
  initiator:  { util: 0.3, assists: 0.2, kast: 0.2, sense: 0.3 },
  controller: { fdAvoid: 0.3, sense: 0.25, kast: 0.2, util: 0.15, impact: 0.1 },
  sentinel:   { fdAvoid: 0.35, clutch: 0.2, sense: 0.25, kast: 0.2 },
};

export interface RoleFit {
  role: Role;
  fit: number | null;      // 0-100
  coverage: number;        // kullanılabilen ağırlık payı (0-1)
  topComponents: string[]; // en çok katkı veren bileşen adları (TR)
}

export interface PlayerFits {
  pm: PlayerMetrics;
  fits: Record<Role, RoleFit>;
  bestRole: Role | null;
}

function fitFor(comps: Components, weights: Record<string, number>): RoleFit & { role: Role } {
  let sum = 0, wSum = 0;
  const contrib: [string, number][] = [];
  for (const [key, w] of Object.entries(weights)) {
    const v = comps[key];
    if (v !== null && v !== undefined) {
      sum += v * w;
      wSum += w;
      contrib.push([key, v * w]);
    }
  }
  // Ağırlıkların yarısından azı doluysa puan güvenilmez → null
  if (wSum < 0.5)
    return { role: "flex", fit: null, coverage: wSum, topComponents: [] };
  contrib.sort((a, b) => b[1] - a[1]);
  return {
    role: "flex",
    fit: sum / wSum,
    coverage: wSum,
    topComponents: contrib.slice(0, 2).map(([k]) => COMPONENT_TR[k]),
  };
}

export function computePlayerFits(pms: PlayerMetrics[]): PlayerFits[] {
  return pms
    .filter((pm) => pm.games >= 2) // tek maçlık veriyle rol önerilmez
    .map((pm) => {
      const comps = extractComponents(pm);
      const core = (Object.keys(ROLE_WEIGHTS) as (keyof typeof ROLE_WEIGHTS)[]).map(
        (role) => ({ ...fitFor(comps, ROLE_WEIGHTS[role]), role: role as Role })
      );
      // Flex = dört çekirdek rolün ortalaması (çok yönlülük)
      const known = core.filter((c) => c.fit !== null);
      const flexFit: RoleFit = {
        role: "flex",
        fit: known.length >= 3 ? known.reduce((a, c) => a + c.fit!, 0) / known.length : null,
        coverage: known.length / 4,
        topComponents: ["çok yönlülük"],
      };
      const fits = Object.fromEntries(
        [...core, flexFit].map((c) => [c.role, c])
      ) as Record<Role, RoleFit>;
      const ranked = [...core, flexFit]
        .filter((c) => c.fit !== null)
        .sort((a, b) => b.fit! - a.fit!);
      return { pm, fits, bestRole: ranked[0]?.role ?? null };
    });
}

// ─── Dizilim optimizasyonu ─────────────────────────────────────────────────

export interface Assignment {
  slot: Role;
  playerId: string;
  playerName: string;
  currentRole: Role;
  fit: number | null;
  currentFit: number | null; // oyuncunun ŞU ANKİ rolündeki uyumu
  reasoning: string;
  agentWarning: boolean; // önerilen rolde ajan havuzu yok
}

export interface LineupResult {
  assignments: Assignment[];
  totalScore: number;
  currentScore: number | null; // mevcut rollerin puanı (karşılaştırma)
  changes: number;             // kaç oyuncunun rolü değişiyor
}

const MISSING_PENALTY = 30; // uyumu bilinmeyen slot için kötümser taban

function hasAgentForRole(agentPool: string[], role: Role): boolean {
  if (role === "flex") return true;
  if (agentPool.length === 0) return true; // havuz bilinmiyorsa uyarma
  return agentPool.some((a) => AGENT_ROLES[a.trim().toLowerCase()] === role);
}

export function optimizeLineup(playerFits: PlayerFits[]): LineupResult | null {
  const candidates = playerFits.slice(0, 10); // n≤10 → maks 30.240 permütasyon
  if (candidates.length < 5) return null;

  const score = (p: PlayerFits, role: Role) => p.fits[role].fit ?? MISSING_PENALTY;

  let best: number[] | null = null;
  let bestScore = -1;

  // 5'li sıralı seçim: index dizisi → SLOT_ROLES sırasına atanır
  const n = candidates.length;
  const idx: number[] = [];
  const used = new Array(n).fill(false);
  const rec = (depth: number, acc: number) => {
    if (depth === 5) {
      if (acc > bestScore) {
        bestScore = acc;
        best = [...idx];
      }
      return;
    }
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      used[i] = true;
      idx.push(i);
      rec(depth + 1, acc + score(candidates[i], SLOT_ROLES[depth]));
      idx.pop();
      used[i] = false;
    }
  };
  rec(0, 0);
  if (!best) return null;

  const assignments: Assignment[] = (best as number[]).map((ci, slotIdx) => {
    const p = candidates[ci];
    const slot = SLOT_ROLES[slotIdx];
    const rf = p.fits[slot];
    const cur = p.pm.player.role;
    const curFit = p.fits[cur].fit;
    const parts: string[] = [];
    if (rf.fit !== null) {
      parts.push(`${ROLE_TR[slot]} uyumu ${Math.round(rf.fit)}/100`);
      if (rf.topComponents.length > 0) parts.push(`güçlü yönleri: ${rf.topComponents.join(", ")}`);
    } else {
      parts.push("bu rol için veri yetersiz — mevcut istatistikler puanlamaya yetmedi");
    }
    if (slot !== cur && curFit !== null && rf.fit !== null) {
      const delta = rf.fit - curFit;
      parts.push(
        delta >= 0
          ? `şu anki rolüne (${ROLE_TR[cur]}, ${Math.round(curFit)}) göre +${Math.round(delta)} puan`
          : `şu anki rolü (${ROLE_TR[cur]}, ${Math.round(curFit)}) aslında ${Math.round(-delta)} puan önde ama takım toplamı bu dizilimle daha yüksek`
      );
    }
    return {
      slot,
      playerId: p.pm.player.id,
      playerName: p.pm.player.name,
      currentRole: cur,
      fit: rf.fit,
      currentFit: curFit,
      reasoning: parts.join(" · "),
      agentWarning: !hasAgentForRole(p.pm.player.agentPool, slot),
    };
  });

  // Mevcut dizilim puanı: oyuncular kendi beyan ettikleri rollerde
  const declared = candidates.slice(0, 5);
  let currentScore: number | null = 0;
  for (const p of declared) {
    const f = p.fits[p.pm.player.role].fit;
    if (f === null) {
      currentScore = null;
      break;
    }
    currentScore += f;
  }

  return {
    assignments,
    totalScore: bestScore,
    currentScore,
    changes: assignments.filter((a) => a.slot !== a.currentRole).length,
  };
}
