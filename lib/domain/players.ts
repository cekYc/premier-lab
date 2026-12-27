import type { Team } from "./types";

/** Maç kaydındaki oyuncunun adı; kadrodan çıkmış olabilir. */
export function playerName(team: Team | null, id: string): string {
  const player = team?.players.find((p) => p.id === id);
  if (player) return player.name;
  if (id.startsWith("guest:") && id.includes("#")) return id.slice("guest:".length).split("#")[0];
  return "Eski oyuncu";
}
