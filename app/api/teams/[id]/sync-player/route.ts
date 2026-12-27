import { connect } from "@/lib/server/connection";
import { notFound, readBody, route } from "@/lib/server/http";
import { riotIdInput } from "@/lib/server/input";
import { getTeam } from "@/lib/server/store";
import { syncFromPlayer } from "@/lib/server/sync";

/** Eski sezonları, o takımda oynamış birinin geçmişinden bulur. */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const { riotId } = await readBody(req, riotIdInput);
  const team = getTeam(id);
  if (!team) throw notFound("Takım");
  const { client } = connect();
  return { report: await syncFromPlayer(client, team, riotId.name, riotId.tag) };
});
