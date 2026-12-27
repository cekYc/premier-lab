// Birden fazla takımı olanlar için hangi takımın gösterildiği (çerezde tutulur).
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { isDemoTeam } from "../demo/demo";
import type { Team } from "../domain/types";
import { listOwnTeams } from "./store";

const COOKIE = "premier-active-team";

export async function activeTeam(): Promise<Team | null> {
  const teams = listOwnTeams();
  const preferred = (await cookies()).get(COOKIE)?.value;
  return (
    teams.find((t) => t.id === preferred) ?? teams.find((t) => !isDemoTeam(t.id)) ?? teams[0] ?? null
  );
}

export function rememberTeam<T>(res: NextResponse<T>, teamId: string): NextResponse<T> {
  res.cookies.set(COOKIE, teamId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    httpOnly: true,
    sameSite: "lax",
  });
  return res;
}
