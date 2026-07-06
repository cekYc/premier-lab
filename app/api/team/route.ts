import { NextResponse } from "next/server";
import { ACTIVE_TEAM_COOKIE } from "@/lib/active-team";
import { getTeam, upsertTeam } from "@/lib/store";
import { Player, Role, Team } from "@/lib/types";

const ROLES: Role[] = ["duelist", "initiator", "controller", "sentinel", "flex"];

// Aktif takımın Premier senkron kimliğini günceller (kadroya dokunmaz)
export async function PATCH(req: Request) {
  const b = await req.json();
  const team = b.teamId ? getTeam(String(b.teamId)) : null;
  if (!team || team.kind === "opponent")
    return NextResponse.json({ ok: false, error: "Takım bulunamadı." }, { status: 404 });

  if ("premierName" in b) {
    const next = String(b.premierName ?? "").trim() || undefined;
    if (next !== team.premierName) team.scanCache = []; // ad değişti → tarama baştan
    team.premierName = next;
  }
  if ("premierTag" in b)
    team.premierTag = String(b.premierTag ?? "").trim().replace(/^#/, "") || undefined;
  upsertTeam(team);
  return NextResponse.json({ ok: true });
}

// id verilirse o takım güncellenir; verilmezse yeni takım oluşturulur ve
// aktif takım cookie'si yeni takıma çevrilir (çoklu takım workspace).
export async function PUT(req: Request) {
  const body = await req.json();
  const existing = body.id ? getTeam(String(body.id)) : null;
  if (body.id && (!existing || existing.kind === "opponent"))
    return NextResponse.json({ ok: false, error: "Takım bulunamadı." }, { status: 404 });

  const name = String(body.name ?? "").trim();
  if (!name)
    return NextResponse.json({ ok: false, error: "Takım adı zorunlu." }, { status: 400 });

  const id = existing?.id ?? `team-${Date.now()}`;
  const players: Player[] = (body.players ?? [])
    .filter((p: Partial<Player>) => p.name && String(p.name).trim())
    .map((p: Partial<Player>, i: number) => ({
      id: p.id || `pl-${Date.now()}-${i}`,
      name: String(p.name).trim(),
      tag: p.tag ? String(p.tag).trim().replace(/^#/, "") : undefined,
      role: ROLES.includes(p.role as Role) ? (p.role as Role) : "flex",
      agentPool: Array.isArray(p.agentPool) ? p.agentPool : [],
    }));

  const team: Team = {
    id,
    name,
    tag: body.tag ? String(body.tag).trim() : existing?.tag,
    region: body.region ?? existing?.region,
    division: body.division ? Number(body.division) : existing?.division,
    kind: "own",
    players,
  };

  upsertTeam(team);
  const res = NextResponse.json({ ok: true, team, created: !existing });
  if (!existing)
    res.cookies.set(ACTIVE_TEAM_COOKIE, id, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
