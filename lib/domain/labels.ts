// Arayüzde görünen Türkçe karşılıklar. Rol ve ekonomi adları oyuncuların
// kullandığı hâliyle bırakıldı.
import type { BuyType, MatchResult, MatchType, Role, Side, WinMethod } from "./types";

export const ROLE_LABEL: Record<Role, string> = {
  duelist: "Duelist",
  initiator: "Initiator",
  controller: "Controller",
  sentinel: "Sentinel",
  flex: "Flex",
};

export const SIDE_LABEL: Record<Side, string> = { attack: "Saldırı", defense: "Savunma" };

export const BUY_LABEL: Record<BuyType, string> = {
  pistol: "Pistol",
  eco: "Eco",
  force: "Force",
  full: "Full buy",
};

export const RESULT_LABEL: Record<MatchResult, string> = {
  win: "Galibiyet",
  loss: "Mağlubiyet",
  draw: "Beraberlik",
};

export const MATCH_TYPE_LABEL: Record<MatchType, string> = {
  premier: "Premier",
  scrim: "Scrim",
  tournament: "Turnuva",
  other: "Diğer",
};

export const WIN_METHOD_LABEL: Record<WinMethod, string> = {
  elimination: "Eleme",
  detonation: "Spike patladı",
  defuse: "Spike çözüldü",
  time: "Süre bitti",
  surrender: "Teslim",
};

export const VOD_TAGS = [
  "pistol",
  "ilk temas",
  "takas",
  "plant sonrası",
  "retake",
  "ekonomi",
  "kurulum",
  "iletişim",
  "clutch",
  "diğer",
] as const;
