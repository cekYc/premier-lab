import { NextResponse } from "next/server";
import { rememberTeam } from "@/lib/server/active-team";
import { route } from "@/lib/server/http";
import { buildDemo, DEMO_TEAM_ID, isDemoTeam } from "@/lib/demo/demo";
import { updateDb } from "@/lib/server/store";
import type { Database } from "@/lib/domain/types";

function removeDemo(db: Database): void {
  db.matches = db.matches.filter((m) => !isDemoTeam(m.teamId));
  db.teams = db.teams.filter((t) => !isDemoTeam(t.id));
}

/** Örnek takımı ekler. Kendi verinize dokunmaz. */
export const POST = route(async () => {
  updateDb((db) => {
    removeDemo(db);
    const demo = buildDemo(new Date());
    db.teams.push(...demo.teams);
    db.matches.push(...demo.matches);
  });
  return rememberTeam(NextResponse.json({ ok: true, id: DEMO_TEAM_ID }), DEMO_TEAM_ID);
});

export const DELETE = route(async () => updateDb(removeDemo));
