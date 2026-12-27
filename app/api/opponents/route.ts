import { HttpError, readBody, route } from "@/lib/server/http";
import { opponentInput } from "@/lib/server/input";
import { newId, saveTeam } from "@/lib/server/store";
import { findOpponent } from "@/lib/server/teams";

/** Maçları elle girilecek boş bir rakip kaydı açar. */
export const POST = route(async (req) => {
  const { name, tag } = await readBody(req, opponentInput);
  if (findOpponent(name, tag)) throw new HttpError(409, "Bu rakip zaten ekli.");
  const id = newId("opp");
  saveTeam({ id, kind: "opponent", name, tag, players: [] });
  return { id };
});
