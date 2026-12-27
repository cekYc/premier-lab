import { notFound, readBody, route } from "@/lib/server/http";
import { teamInput } from "@/lib/server/input";
import { deleteTeam, getTeam, saveTeam } from "@/lib/server/store";
import { applyTeamInput } from "@/lib/server/teams";

type Params = { id: string };

export const PUT = route<Params>(async (req, { id }) => {
  const input = await readBody(req, teamInput);
  const team = getTeam(id);
  if (!team) throw notFound("Takım");
  const next = applyTeamInput(team, input);
  saveTeam(next);
  return { id, players: next.players };
});

/** Takımı maçlarıyla birlikte siler; önce yedek alınır. Rakipler için de geçerli. */
export const DELETE = route<Params>(async (_req, { id }) => {
  if (!getTeam(id)) throw notFound("Takım");
  deleteTeam(id);
  return {};
});
