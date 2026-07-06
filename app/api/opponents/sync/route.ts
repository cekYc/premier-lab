import { NextResponse } from "next/server";
import { readSettings } from "@/lib/settings";
import { searchPremierTeams, syncPremierTeam } from "@/lib/sync-core";
import { listOpponents, upsertTeam } from "@/lib/store";
import { Team } from "@/lib/types";

// Rakip otomatik scouting: Premier takım adı (+tag) → takımı bul, rakip kaydı
// oluştur/eşle, maç geçmişini çek. Tek istekte tam scouting raporu hazırlanır.
export async function POST(req: Request) {
  const s = readSettings();
  if (!s.henrikApiKey)
    return NextResponse.json(
      { ok: false, error: "API anahtarı kayıtlı değil — Takım sayfasındaki senkron ayarlarına ekleyin." },
      { status: 400 }
    );

  const b = await req.json();
  const name = String(b.name ?? "").trim();
  const tag = String(b.tag ?? "").trim().replace(/^#/, "");
  if (!name)
    return NextResponse.json({ ok: false, error: "Rakip Premier takım adı zorunlu." }, { status: 400 });

  const found = await searchPremierTeams(name, tag || undefined);
  if (!found.ok) return NextResponse.json({ ok: false, error: found.error }, { status: 502 });
  const primary = found.teams[0];

  // Aynı isimli rakip kaydı varsa yeniden kullan (maçlar dedup'lu eklenir)
  const norm = (x: string) => x.trim().toLowerCase();
  const existing = listOpponents().find((t) => norm(t.name) === norm(primary.name));
  const team: Team = existing ?? {
    id: `opp-${Date.now()}`,
    name: primary.name,
    tag: primary.tag || undefined,
    kind: "opponent",
    players: [],
  };
  if (!existing) upsertTeam(team);

  // Tüm sezon kayıtlarının geçmişi taranır — rakibin eski sezonları da gelir
  const result = await syncPremierTeam({
    teamId: team.id,
    premierName: primary.name,
    premierTag: primary.tag || undefined,
    historyTeamIds: found.teams.map((t) => t.id),
  });
  if (!result.ok) return NextResponse.json({ ...result, teamId: team.id }, { status: 502 });
  return NextResponse.json({ ...result, teamId: team.id, name: primary.name, tag: primary.tag });
}
