import { NextResponse } from "next/server";
import { ACTIVE_TEAM_COOKIE, activeTeam } from "@/lib/active-team";
import { isSyncConfigured, readSettings } from "@/lib/settings";
import { searchPremierTeams, syncPremierTeam } from "@/lib/sync-core";
import { upsertTeam } from "@/lib/store";
import { Team } from "@/lib/types";

const norm = (x: unknown) => String(x ?? "").trim().toLowerCase();

// Tek tık senkron: AKTİF takımın Premier maç geçmişini çeker.
// Senkron kimliği (Premier adı/tag) takım başınadır — çoklu takımda her takım
// kendi geçmişini çeker. Hiç takım yoksa ayarlarındaki adla otomatik kurulur.
export async function POST() {
  const s = readSettings();
  if (!s.henrikApiKey)
    return NextResponse.json(
      { ok: false, error: "API anahtarı eksik — Takım sayfasından kaydedin." },
      { status: 400 }
    );

  let team = await activeTeam();
  let teamCreated = false;
  if (!team) {
    if (!isSyncConfigured(s))
      return NextResponse.json(
        { ok: false, error: "Senkron ayarları eksik — Takım sayfasından API anahtarı ve Premier takım adını kaydedin." },
        { status: 400 }
      );
    team = {
      id: `team-${Date.now()}`,
      name: s.premierTeamName!,
      tag: s.premierTeamTag,
      region: s.region,
      kind: "own",
      premierName: s.premierTeamName,
      premierTag: s.premierTeamTag,
      players: [],
    } satisfies Team;
    upsertTeam(team);
    teamCreated = true;
  }

  // Takımın kendi Premier kimliği; eskiden kalma kayıtlar için ayarlardan devral
  let premierName = team.premierName;
  let premierTag = team.premierTag;
  if (!premierName && norm(team.name) === norm(s.premierTeamName)) {
    premierName = s.premierTeamName;
    premierTag = s.premierTeamTag;
    upsertTeam({ ...team, premierName, premierTag }); // kalıcılaştır
  }
  if (!premierName)
    return NextResponse.json(
      {
        ok: false,
        error: `"${team.name}" için Premier takım adı ayarlı değil — Takım sayfasındaki senkron panelinden bu takımın oyun içi Premier adını girin.`,
      },
      { status: 400 }
    );

  // Aynı isim#tag'in tüm sezon kayıtlarını bul — eski sezon maçları da gelsin
  const search = await searchPremierTeams(premierName, premierTag);
  const historyTeamIds = search.ok ? search.teams.map((t) => t.id) : undefined;

  const result = await syncPremierTeam({
    teamId: team.id,
    premierName,
    premierTag,
    historyTeamIds,
  });

  const res = NextResponse.json(
    { ...result, teamCreated },
    result.ok ? undefined : { status: 502 }
  );
  if (teamCreated)
    res.cookies.set(ACTIVE_TEAM_COOKIE, team.id, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
