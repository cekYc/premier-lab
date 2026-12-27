import { connect } from "@/lib/server/connection";
import { readBody, route } from "@/lib/server/http";
import { opponentInput } from "@/lib/server/input";
import { deleteTeam, listMatches, newId, saveTeam } from "@/lib/server/store";
import { findPremierTeam, syncTeam } from "@/lib/server/sync";
import { findOpponent } from "@/lib/server/teams";

/** Rakibi Premier adıyla bulur ve maçlarını indirir. */
export const POST = route(async (req) => {
  const input = await readBody(req, opponentInput);
  const { client, region } = connect();
  const found = await findPremierTeam(client, region, input.name, input.tag);

  // Aynı adlı iki takım karışmasın: eşleşme için etiket de aynı olmalı
  const existing = findOpponent(found.name, found.tag);
  const team = existing ?? {
    id: newId("opp"),
    kind: "opponent" as const,
    name: found.name,
    tag: found.tag,
    players: [],
  };
  saveTeam({
    ...team,
    premierName: found.name,
    premierTag: found.tag,
    division: found.division ?? team.division,
  });
  try {
    return { id: team.id, report: await syncTeam(client, team.id, found) };
  } catch (e) {
    // Hiç maç inmeden hata olduysa boş rakip kaydı bırakma
    if (!existing && listMatches(team.id).length === 0) deleteTeam(team.id, { backup: false });
    throw e;
  }
});
