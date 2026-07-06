import { NextResponse } from "next/server";
import { ACTIVE_TEAM_COOKIE } from "@/lib/active-team";
import { getTeam } from "@/lib/store";

export async function POST(req: Request) {
  const { id } = await req.json();
  const team = getTeam(String(id ?? ""));
  if (!team || team.kind === "opponent")
    return NextResponse.json({ ok: false, error: "Takım bulunamadı." }, { status: 404 });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACTIVE_TEAM_COOKIE, team.id, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
