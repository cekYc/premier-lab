import { notFound, route } from "@/lib/server/http";
import { updateDb } from "@/lib/server/store";

/** Silinen maçların listesini boşaltır; sonraki güncelleme onları geri getirir. */
export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const found = updateDb((db) => {
    const team = db.teams.find((t) => t.id === id);
    if (team) team.ignoredMatches = undefined;
    return Boolean(team);
  });
  if (!found) throw notFound("Takım");
  return {};
});
