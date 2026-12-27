// Oyunun değişen bilgileri: ajanlar, haritalar, kümeler, bölgeler.
// Yeni ajan ya da harita çıktığında yalnızca bu dosya güncellenir.
// Son kontrol: Aralık 2026 (13.11 yaması).
import type { AgentRole, Role } from "./types";

const AGENTS_BY_ROLE: Record<AgentRole, readonly string[]> = {
  duelist: ["Hush", "Iso", "Jett", "Neon", "Phoenix", "Raze", "Reyna", "Waylay", "Yoru"],
  initiator: ["Breach", "Fade", "Gekko", "KAY/O", "Skye", "Sova", "Tejo"],
  controller: ["Astra", "Brimstone", "Clove", "Harbor", "Miks", "Omen", "Viper"],
  sentinel: ["Chamber", "Cypher", "Deadlock", "Killjoy", "Sage", "Veto", "Vyse"],
};

const agentKey = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

const ROLE_BY_AGENT = new Map<string, AgentRole>(
  (Object.entries(AGENTS_BY_ROLE) as [AgentRole, readonly string[]][]).flatMap(([role, agents]) =>
    agents.map((a) => [agentKey(a), role] as const)
  )
);

export const AGENTS: readonly string[] = Object.values(AGENTS_BY_ROLE)
  .flat()
  .sort((a, b) => a.localeCompare(b, "en"));

export const agentRole = (agent?: string): AgentRole | null =>
  agent ? (ROLE_BY_AGENT.get(agentKey(agent)) ?? null) : null;

/** Oynanan ajanlardan rol tahmini: çoğunluk rolü, belirgin değilse "flex". */
export function guessRole(agentsPlayed: readonly (string | undefined)[]): Role {
  const counts = new Map<AgentRole, number>();
  for (const a of agentsPlayed) {
    const role = agentRole(a);
    if (role) counts.set(role, (counts.get(role) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] / total > 0.5 ? top[0] : "flex";
}

export interface MapInfo {
  name: string;
  sites: readonly string[];
}

const AB = ["A", "B"] as const;
const ABC = ["A", "B", "C"] as const;

export const MAPS: readonly MapInfo[] = [
  { name: "Abyss", sites: AB },
  { name: "Ascent", sites: AB },
  { name: "Bind", sites: AB },
  { name: "Breeze", sites: AB },
  { name: "Corrode", sites: AB },
  { name: "Fracture", sites: AB },
  { name: "Haven", sites: ABC },
  { name: "Icebox", sites: AB },
  { name: "Lotus", sites: ABC },
  { name: "Pearl", sites: AB },
  { name: "Split", sites: AB },
  { name: "Summit", sites: AB },
  { name: "Sunset", sites: AB },
];

export const MAP_NAMES: readonly string[] = MAPS.map((m) => m.name);

/** Havuz her act değişir; kullanıcı Ayarlar'dan günceller, bu yalnızca başlangıç. */
export const DEFAULT_MAP_POOL: readonly string[] = [
  "Abyss",
  "Bind",
  "Corrode",
  "Haven",
  "Lotus",
  "Summit",
  "Sunset",
];

/** Haritadaki spike bölgesi sayısı. Tanınmayan haritada null. */
export const siteCount = (map: string): number | null =>
  MAPS.find((m) => m.name.toLowerCase() === map.trim().toLowerCase())?.sites.length ?? null;

export const REGIONS = ["eu", "na", "ap", "kr", "latam", "br"] as const;
export type Region = (typeof REGIONS)[number];

export const REGION_LABEL: Record<Region, string> = {
  eu: "Avrupa (Türkiye dahil)",
  na: "Kuzey Amerika",
  ap: "Asya Pasifik",
  kr: "Kore",
  latam: "Latin Amerika",
  br: "Brezilya",
};

/** 1 = Open 1 … 20 = Elite 5, 21 = Contender, 22 = Invite. */
export const DIVISIONS: readonly string[] = [
  ...["Open", "Intermediate", "Advanced", "Elite"].flatMap((d) =>
    [1, 2, 3, 4, 5].map((n) => `${d} ${n}`)
  ),
  "Contender",
  "Invite",
];

export const divisionLabel = (division?: number): string | null =>
  division ? (DIVISIONS[division - 1] ?? null) : null;
