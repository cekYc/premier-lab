import { connect } from "@/lib/server/connection";
import { notFound, route } from "@/lib/server/http";
import { getTeam, updateDb } from "@/lib/server/store";
import { findPremierTeam, syncTeam } from "@/lib/server/sync";

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("en") === b.trim().toLocaleLowerCase("en");

/** Takımın bu sezonki Premier maçlarını indirir. Rakipler için de geçerli. */
export const POST = route<{ id: string }>(async (_req, { id }) => {
  const team = getTeam(id);
  if (!team) throw notFound("Takım");
  const { client, region } = connect();
  const found = await findPremierTeam(
    client,
    region,
    team.premierName ?? team.name,
    team.premierName ? team.premierTag : (team.premierTag ?? team.tag)
  );
  updateDb((db) => {
    const saved = db.teams.find((t) => t.id === id);
    if (!saved) return;
    // Ad elle yazıldıysa oyundaki yazımıyla düzelt; farklı bir takma ada dokunma
    if (sameName(saved.name, found.name)) {
      saved.name = found.name;
      saved.tag = found.tag;
    }
    saved.premierName = found.name;
    saved.premierTag = found.tag;
    saved.division = found.division ?? saved.division;
  });
  return { report: await syncTeam(client, id, found) };
});
