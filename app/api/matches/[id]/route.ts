import { NextResponse } from "next/server";
import { parseMatchInput } from "@/lib/match-input";
import { deleteMatch, getMatch, listMatches, updateMatch } from "@/lib/store";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  deleteMatch(id);
  return NextResponse.json({ ok: true });
}

// Maç düzenleme: form alanlarını günceller; id/teamId/source/VOD notları korunur.
// Round detaylı maçlarda özet düzenlenmez (gerçekler round kayıtlarından gelir).
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const b = await req.json();
  const parsed = parseMatchInput(b);
  if (!parsed.ok)
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });

  const v = parsed.value;

  // Gün değiştiyse gün içi sırayı yeni güne göre yeniden ata (en üste)
  const old = getMatch(id);
  let newSeq: number | undefined;
  if (old && old.date.slice(0, 10) !== v.date.slice(0, 10)) {
    const sameDay = listMatches(old.teamId).filter(
      (m) => m.id !== id && m.date.slice(0, 10) === v.date.slice(0, 10)
    );
    newSeq = sameDay.length > 0 ? Math.max(...sameDay.map((m) => m.seq ?? 0)) + 1 : 0;
  }

  let blocked = false;
  const ok = updateMatch(id, (m) => {
    if (m.rounds && m.rounds.length > 0) {
      blocked = true;
      return;
    }
    if (newSeq !== undefined) m.seq = newSeq;
    m.date = v.date;
    m.map = v.map;
    m.opponent = v.opponent;
    m.matchType = v.matchType;
    m.roundsWon = v.roundsWon;
    m.roundsLost = v.roundsLost;
    m.result = v.result;
    m.roundSummary = v.summary;
    m.playerStats = v.playerStats;
    m.notes = v.notes;
  });
  if (!ok) return NextResponse.json({ ok: false, error: "Maç bulunamadı." }, { status: 404 });
  if (blocked)
    return NextResponse.json(
      { ok: false, error: "Round detaylı maçlar özet formuyla düzenlenemez." },
      { status: 400 }
    );
  return NextResponse.json({ ok: true });
}

// VOD linki gibi maç üstü alanları günceller
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  const ok = updateMatch(id, (m) => {
    if ("vodUrl" in body) m.vodUrl = String(body.vodUrl ?? "").trim() || undefined;
    if ("notes" in body) m.notes = String(body.notes ?? "").trim() || undefined;
  });
  if (!ok) return NextResponse.json({ ok: false, error: "Maç bulunamadı." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
