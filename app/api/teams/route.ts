import { NextResponse } from "next/server";
import { rememberTeam } from "@/lib/server/active-team";
import { readBody, route } from "@/lib/server/http";
import { teamInput } from "@/lib/server/input";
import { saveTeam } from "@/lib/server/store";
import { applyTeamInput } from "@/lib/server/teams";

/** Yeni takım oluşturur ve onu etkin takım yapar. */
export const POST = route(async (req) => {
  const team = applyTeamInput(null, await readBody(req, teamInput));
  saveTeam(team);
  return rememberTeam(NextResponse.json({ ok: true, id: team.id }), team.id);
});
