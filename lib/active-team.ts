// Aktif takım seçimi cookie'de tutulur — çoklu takım workspace'inin temeli.
// Server component ve route handler'lardan çağrılır.
import { cookies } from "next/headers";
import { getActiveTeam } from "./store";
import { Team } from "./types";

export const ACTIVE_TEAM_COOKIE = "premier-active-team";

export async function activeTeam(): Promise<Team | null> {
  const c = await cookies();
  return getActiveTeam(c.get(ACTIVE_TEAM_COOKIE)?.value);
}
