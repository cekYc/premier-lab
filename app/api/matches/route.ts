import { HttpError, notFound, readBody, route } from "@/lib/server/http";
import { matchInput } from "@/lib/server/input";
import { getTeam, newId, saveMatch } from "@/lib/server/store";
import { resultOf, type Match } from "@/lib/domain/types";

export const POST = route(async (req) => {
  const { statRows, ...input } = await readBody(req, matchInput);
  const team = getTeam(input.teamId);
  if (!team) throw notFound("Takım");
  const playerStats = statRows.flatMap((r) => (r.stats ? [r.stats] : []));
  if (playerStats.some((s) => !team.players.some((p) => p.id === s.playerId)))
    throw new HttpError(400, "Kadro değişmiş. Sayfayı yenileyip yeniden deneyin.");

  const match: Match = {
    ...input,
    id: newId("m"),
    source: "manual",
    result: resultOf(input.roundsWon, input.roundsLost),
    playerStats,
  };
  saveMatch(match);
  return { id: match.id };
});
