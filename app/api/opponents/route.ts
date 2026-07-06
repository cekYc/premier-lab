import { NextResponse } from "next/server";
import { upsertTeam } from "@/lib/store";
import { Player, Role, Team } from "@/lib/types";

const ROLES: Role[] = ["duelist", "initiator", "controller", "sentinel", "flex"];

// Scouting için rakip takım oluşturur/günceller. Kadro opsiyoneldir —
// takım düzeyi analiz kadrosuz da çalışır.
export async function POST(req: Request) {
  const body = await req.json();
  const name = String(body.name ?? "").trim();
  if (!name)
    return NextResponse.json({ ok: false, error: "Rakip adı zorunlu." }, { status: 400 });

  const id = body.id || `opp-${Date.now()}`;
  const players: Player[] = (body.players ?? [])
    .filter((p: Partial<Player>) => p.name && String(p.name).trim())
    .map((p: Partial<Player>, i: number) => ({
      id: p.id || `${id}-p${i}`,
      name: String(p.name).trim(),
      tag: p.tag ? String(p.tag).trim().replace(/^#/, "") : undefined,
      role: ROLES.includes(p.role as Role) ? (p.role as Role) : "flex",
      agentPool: Array.isArray(p.agentPool) ? p.agentPool : [],
    }));

  const team: Team = {
    id,
    name,
    tag: body.tag ? String(body.tag).trim() : undefined,
    division: body.division ? Number(body.division) : undefined,
    kind: "opponent",
    players,
  };

  upsertTeam(team);
  return NextResponse.json({ ok: true, id });
}
