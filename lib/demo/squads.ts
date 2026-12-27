// Demo takımlarının kadroları, eğilimleri ve maç programı.
import type { Role, VodNote } from "../domain/types";

/** Ağırlıklar 1 civarındadır; büyük olan olayda o oyuncu daha sık seçilir. */
export interface Skill {
  kill: number;
  death: number;
  firstKill: number;
  firstDeath: number;
  assist: number;
  headshot: number;
  /** Ölümünün takas edilme eğilimi. */
  tradable?: number;
}

export interface SquadPlayer {
  id: string;
  name: string;
  tag: string;
  role: Role;
  agents: string[];
  skill: Skill & { tradable: number };
}

export interface Fixture {
  map: string;
  opponent: string;
  daysAgo: number;
  /** Aynı akşamın ikinci maçı. */
  second?: boolean;
  /** Full buy roundlarında kazanma olasılığı. */
  attack: number;
  defense: number;
  /** Saldırıda bölge tercihi; yazılmazsa eşit. */
  sites?: Record<string, number>;
}

export interface Squad {
  slug: string;
  kind: "own" | "opponent";
  name: string;
  tag: string;
  division: number;
  pistol: number;
  /** Bir ölümün takas edilme olasılığı. */
  trade: number;
  /** Kazanılan / kaybedilen roundda ilk kill'in bizden gelme olasılığı. */
  opening: { whenWon: number; whenLost: number };
  players: SquadPlayer[];
  fixtures: Fixture[];
}

export const OWN_TEAM: Squad = {
  slug: "poyraz",
  kind: "own",
  name: "Poyraz",
  tag: "PYRZ",
  division: 12,
  pistol: 0.27,
  trade: 0.2,
  opening: { whenWon: 0.7, whenLost: 0.32 },
  players: [
    {
      id: "p1",
      name: "Kaan",
      tag: "DEMO1",
      role: "duelist",
      agents: ["Jett", "Raze"],
      skill: { kill: 1.45, death: 1.1, firstKill: 2.6, firstDeath: 1.5, assist: 0.6, headshot: 29, tradable: 1.1 },
    },
    {
      id: "p2",
      name: "Deren",
      tag: "DEMO2",
      role: "initiator",
      agents: ["Sova", "Fade"],
      skill: { kill: 1.15, death: 0.9, firstKill: 1.1, firstDeath: 0.7, assist: 1.9, headshot: 24, tradable: 1.4 },
    },
    {
      id: "p3",
      name: "Mert",
      tag: "DEMO3",
      role: "controller",
      agents: ["Omen", "Viper"],
      skill: { kill: 0.7, death: 1.25, firstKill: 0.5, firstDeath: 0.9, assist: 1.1, headshot: 16, tradable: 0.5 },
    },
    {
      id: "p4",
      name: "Ezgi",
      tag: "DEMO4",
      role: "sentinel",
      agents: ["Killjoy", "Cypher"],
      skill: { kill: 1.05, death: 1.05, firstKill: 1.2, firstDeath: 2.1, assist: 0.6, headshot: 21, tradable: 0.7 },
    },
    {
      id: "p5",
      name: "Baran",
      tag: "DEMO5",
      role: "flex",
      agents: ["KAY/O", "Skye", "Gekko"],
      skill: { kill: 0.8, death: 0.8, firstKill: 0.6, firstDeath: 0.5, assist: 1.4, headshot: 15, tradable: 1.4 },
    },
  ],
  fixtures: [
    { map: "Sunset", opponent: "Lodos", daysAgo: 47, attack: 0.47, defense: 0.49, sites: { A: 9, B: 1 } },
    { map: "Bind", opponent: "Meltem", daysAgo: 45, attack: 0.57, defense: 0.27 },
    { map: "Haven", opponent: "Keşişleme", daysAgo: 40, attack: 0.51, defense: 0.53 },
    { map: "Corrode", opponent: "Yıldız", daysAgo: 38, attack: 0.47, defense: 0.49 },
    { map: "Bind", opponent: "İmbat", daysAgo: 33, attack: 0.59, defense: 0.29 },
    { map: "Sunset", opponent: "Gündoğusu", daysAgo: 31, attack: 0.49, defense: 0.52, sites: { A: 9, B: 1 } },
    { map: "Lotus", opponent: "Samyeli", daysAgo: 26, attack: 0.52, defense: 0.55 },
    { map: "Haven", opponent: "Lodos", daysAgo: 24, attack: 0.49, defense: 0.51 },
    { map: "Bind", opponent: "Yıldız", daysAgo: 19, attack: 0.55, defense: 0.30 },
    { map: "Lotus", opponent: "Meltem", daysAgo: 17, attack: 0.54, defense: 0.52 },
    { map: "Sunset", opponent: "Keşişleme", daysAgo: 10, attack: 0.51, defense: 0.53, sites: { A: 9, B: 1 } },
    { map: "Summit", opponent: "Samyeli", daysAgo: 10, second: true, attack: 0.45, defense: 0.47 },
    { map: "Haven", opponent: "İmbat", daysAgo: 4, attack: 0.53, defense: 0.52 },
    { map: "Corrode", opponent: "Gündoğusu", daysAgo: 3, attack: 0.52, defense: 0.49 },
  ].reverse(),
};

export const OPPONENT: Squad = {
  slug: "karayel",
  kind: "opponent",
  name: "Karayel",
  tag: "KRYL",
  division: 12,
  pistol: 0.74,
  trade: 0.18,
  opening: { whenWon: 0.62, whenLost: 0.38 },
  players: [
    {
      id: "k1",
      name: "Vira",
      tag: "DEMO6",
      role: "duelist",
      agents: ["Neon", "Jett"],
      skill: { kill: 1.5, death: 1.1, firstKill: 2.8, firstDeath: 1.8, assist: 0.5, headshot: 27, tradable: 0.9 },
    },
    {
      id: "k2",
      name: "Orsa",
      tag: "DEMO7",
      role: "initiator",
      agents: ["Fade", "Tejo"],
      skill: { kill: 1, death: 1, firstKill: 1, firstDeath: 1, assist: 1.7, headshot: 21, tradable: 1 },
    },
    {
      id: "k3",
      name: "Pupa",
      tag: "DEMO8",
      role: "controller",
      agents: ["Omen", "Clove"],
      skill: { kill: 0.9, death: 1, firstKill: 0.6, firstDeath: 0.8, assist: 1.2, headshot: 18, tradable: 1 },
    },
    {
      id: "k4",
      name: "Tramola",
      tag: "DEMO9",
      role: "sentinel",
      agents: ["Cypher", "Vyse"],
      skill: { kill: 0.9, death: 0.9, firstKill: 0.6, firstDeath: 0.6, assist: 0.7, headshot: 20, tradable: 1 },
    },
    {
      id: "k5",
      name: "Alesta",
      tag: "DEMO10",
      role: "flex",
      agents: ["Skye", "Viper"],
      skill: { kill: 0.9, death: 1, firstKill: 0.8, firstDeath: 0.8, assist: 1.2, headshot: 19, tradable: 1 },
    },
  ],
  fixtures: [
    { map: "Bind", opponent: "Yıldız", daysAgo: 4, attack: 0.68, defense: 0.7 },
    { map: "Haven", opponent: "Samyeli", daysAgo: 5, attack: 0.52, defense: 0.3, sites: { A: 9, B: 1, C: 1 } },
    { map: "Lotus", opponent: "Meltem", daysAgo: 11, attack: 0.46, defense: 0.42 },
    { map: "Bind", opponent: "Lodos", daysAgo: 12, attack: 0.66, defense: 0.7 },
    { map: "Haven", opponent: "Gündoğusu", daysAgo: 18, attack: 0.52, defense: 0.3, sites: { A: 9, B: 1, C: 1 } },
    { map: "Sunset", opponent: "Keşişleme", daysAgo: 19, attack: 0.56, defense: 0.54 },
    { map: "Haven", opponent: "İmbat", daysAgo: 25, attack: 0.5, defense: 0.32, sites: { A: 9, B: 1, C: 1 } },
    { map: "Bind", opponent: "Meltem", daysAgo: 26, attack: 0.68, defense: 0.66 },
    { map: "Lotus", opponent: "Yıldız", daysAgo: 32, attack: 0.48, defense: 0.44 },
    { map: "Sunset", opponent: "Lodos", daysAgo: 33, attack: 0.55, defense: 0.56 },
  ],
};

export const matchNotes: VodNote[] = [
  { id: "demo-note-1", timeSec: 312, roundNo: 3, tag: "takas", note: "Mert ana koridorda yalnız öldü, yakında kimse yoktu." },
  { id: "demo-note-2", timeSec: 1105, roundNo: 9, tag: "retake", note: "Üç kişi ayrı ayrı girdi. Önce toplanmalıydık." },
  { id: "demo-note-3", timeSec: 1562, roundNo: 13, tag: "pistol", note: "Plan konuşulmadan koştuk, yetenekler elimizde kaldı." },
];
