import { NextResponse } from "next/server";
import { activeTeam } from "@/lib/active-team";
import { syncFromPlayerHistory } from "@/lib/sync-core";
import { getTeam } from "@/lib/store";

// Oyuncu üzerinden geçmiş çekme: bu sezon Premier kaydı olmayan (eski) takımlar
// için tek yol. Kadrodan bir oyuncunun Riot ID'siyle premier geçmişi taranır,
// hedef takım adıyla eşleşen maçlar içe aktarılır.
export async function POST(req: Request) {
  const b = await req.json();
  const team = b.teamId ? getTeam(String(b.teamId)) : await activeTeam();
  if (!team || team.kind === "opponent")
    return NextResponse.json({ ok: false, error: "Takım bulunamadı." }, { status: 400 });

  const riotId = String(b.riotId ?? "").trim();
  const hashIdx = riotId.lastIndexOf("#");
  if (hashIdx <= 0 || hashIdx === riotId.length - 1)
    return NextResponse.json(
      { ok: false, error: "Riot ID'yi isim#tag biçiminde girin (örn. Oyuncu#TR1)." },
      { status: 400 }
    );
  const riotName = riotId.slice(0, hashIdx).trim();
  const riotTag = riotId.slice(hashIdx + 1).trim();

  const result = await syncFromPlayerHistory({
    teamId: team.id,
    teamPremierName: team.premierName ?? team.name,
    riotName,
    riotTag,
  });
  if (!result.ok) return NextResponse.json(result, { status: 502 });
  return NextResponse.json(result);
}
