import { NextResponse } from "next/server";
import { activeTeam } from "@/lib/active-team";
import { parseMatchInput } from "@/lib/match-input";
import { addMatch, getTeam } from "@/lib/store";
import { Match } from "@/lib/types";

export async function POST(req: Request) {
  const b = await req.json();
  // teamId verilirse o takıma (örn. scouting'deki rakip), verilmezse aktif takıma
  const team = b.teamId ? getTeam(String(b.teamId)) : await activeTeam();
  if (!team)
    return NextResponse.json(
      { ok: false, error: "Takım bulunamadı. Önce takım oluşturun." },
      { status: 400 }
    );

  const parsed = parseMatchInput(b);
  if (!parsed.ok)
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });

  const v = parsed.value;
  const match: Match = {
    id: `m-${Date.now()}`,
    teamId: team.id,
    source: "manual",
    date: v.date,
    map: v.map,
    opponent: v.opponent,
    matchType: v.matchType,
    roundsWon: v.roundsWon,
    roundsLost: v.roundsLost,
    result: v.result,
    roundSummary: v.summary,
    playerStats: v.playerStats,
    notes: v.notes,
  };

  const res = addMatch(match);
  if (!res.ok) return NextResponse.json({ ok: false, error: res.reason }, { status: 409 });
  return NextResponse.json({ ok: true, id: match.id });
}
