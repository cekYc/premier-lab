// Bütün referans değerler. Teşhis, arayüz ve Rehber sayfası aynı tabloyu okur.
//
// `typical` değerleri Aralık 2026'da iki açık veri kümesinden ölçüldü:
// - Dereceli: Hugging Face, slay048/valorant-random-matches-detailed (Haziran 2026
//   maçları, Iron-Immortal; rastgele 4.816 maç, 101.159 round).
// - Profesyonel: Kaggle, ryanluong1 VCT veri kümesi (2023-26), karşılaştırma için.
// Premier'a özel açık veri olmadığı için en yakın örnek budur. Yuvarlanmış dereceli
// ortalamalar kullanılır; ortalamadan sapmanın kanıt sayılıp sayılmayacağına
// signals.ts ve findings.ts karar verir.
import type { Role } from "../domain/types";

export type RateKey =
  | "round"
  | "attack"
  | "defense"
  | "pistol"
  | "afterPistol"
  | "evenBuy"
  | "antiEco"
  | "full"
  | "force"
  | "eco"
  | "postPlant"
  | "retake"
  | "openingRate"
  | "openingWon"
  | "openingLost"
  | "trade";

export interface Benchmark {
  label: string;
  /** Bir cümlede ne ölçtüğü. */
  help: string;
  /** Dengeli bir takımın ortalaması. */
  typical: number;
}

/** Spike kurulduktan sonra saldıranın kazanma oranı; retake bunun tersidir. */
const POST_PLANT = 0.72;
/** İlk kill'i alan takımın kazanma oranı; ilk ölümü veren için tersi. */
const OPENING = 0.69;

export const TEAM_BENCHMARKS: Record<RateKey, Benchmark> = {
  round: {
    label: "Round kazanma",
    help: "Oynanan bütün roundların kaçını kazandınız.",
    typical: 0.5,
  },
  attack: {
    label: "Saldırı",
    help: "Saldırı tarafında kazanılan roundlar.",
    typical: 0.5,
  },
  defense: {
    label: "Savunma",
    help: "Savunma tarafında kazanılan roundlar.",
    typical: 0.5,
  },
  pistol: {
    label: "Pistol",
    help: "İki yarının ilk roundu (1. ve 13. round).",
    typical: 0.5,
  },
  afterPistol: {
    label: "Pistol sonrası",
    help: "Kazandığınız pistolün hemen ardındaki round. Rakip genelde silahsızdır.",
    typical: 0.8,
  },
  evenBuy: {
    label: "Eşit ekonomi",
    help: "İki takımın da full buy yaptığı roundlar. En adil karşılaştırma.",
    typical: 0.5,
  },
  antiEco: {
    label: "Rakip eco'dayken",
    help: "Siz silahlıyken rakibin eco yaptığı roundlar.",
    typical: 0.79,
  },
  full: {
    label: "Full buy",
    help: "Full buy yaptığınız bütün roundlar. Zayıf alım yapan rakipler de dahil olduğu için ortalaması %50'nin üstündedir.",
    typical: 0.55,
  },
  force: {
    label: "Force",
    help: "Yarım ekonomiyle silah aldığınız roundlar.",
    typical: 0.45,
  },
  eco: {
    label: "Eco",
    help: "Para biriktirdiğiniz roundlar. Düşük olması normaldir.",
    typical: 0.25,
  },
  postPlant: {
    label: "Plant sonrası",
    help: "Saldırıda spike'ı kurduktan sonra kazandığınız roundlar.",
    typical: POST_PLANT,
  },
  retake: {
    label: "Retake",
    help: "Savunmada rakip spike'ı kurduktan sonra kazandığınız roundlar.",
    typical: 1 - POST_PLANT,
  },
  openingRate: {
    label: "İlk kill",
    help: "Roundların kaçında ilk kill sizden geldi.",
    typical: 0.5,
  },
  openingWon: {
    label: "5v4 kapatma",
    help: "İlk kill'i aldığınız roundların kaçını kazandınız.",
    typical: OPENING,
  },
  openingLost: {
    label: "4v5 çevirme",
    help: "İlk ölümü verdiğiniz roundların kaçını yine de kazandınız.",
    typical: 1 - OPENING,
  },
  trade: {
    label: "Takas",
    help: "Ölümlerinizin kaçında katil, 5 saniye içinde takımınızca öldürüldü.",
    typical: 0.2,
  },
};

export interface RoleTypical {
  /** Round başına. */
  firstKill: number;
  firstDeath: number;
  adr: number;
  /** Maç başına 3 ve üzeri kill alınan round. */
  multikills: number;
}

/** Rol ortalamaları (Gold ve üstü). Her oyuncu kendi rolüyle karşılaştırılır. */
export const ROLE_TYPICAL: Record<Role, RoleTypical> = {
  duelist: { firstKill: 0.135, firstDeath: 0.14, adr: 149, multikills: 1.35 },
  initiator: { firstKill: 0.06, firstDeath: 0.067, adr: 130, multikills: 0.9 },
  controller: { firstKill: 0.069, firstDeath: 0.073, adr: 140, multikills: 1.1 },
  sentinel: { firstKill: 0.101, firstDeath: 0.093, adr: 136, multikills: 1.1 },
  flex: { firstKill: 0.1, firstDeath: 0.1, adr: 140, multikills: 1.14 },
};

export const PLAYER_TYPICAL = {
  /** KAST yüzdesi. Seviyeden neredeyse bağımsızdır. */
  kast: 71,
  /** Oyuncunun takas edilen ölümleri. */
  traded: 0.195,
} as const;

/**
 * 1vX kazanma ortalamaları. 1v1 ile 1v4 aynı kefeye konmasın diye oyuncunun
 * kazandığı clutch, girdiği durumların bu toplamıyla karşılaştırılır.
 */
export const CLUTCH_ODDS: readonly number[] = [0, 0.6, 0.22, 0.062, 0.017, 0.005];

/** Plant'lerin tek bölgeye yığılması: eşit dağılımın kaç katı fazla sayılır. */
export const PREDICTABLE_SHARE_RATIO = 1.3;
