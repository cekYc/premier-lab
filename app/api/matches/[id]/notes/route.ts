import { NextResponse } from "next/server";
import { updateMatch } from "@/lib/store";
import { VodNote } from "@/lib/types";

// "mm:ss" veya "hh:mm:ss" → saniye
function parseTime(s: unknown): number | undefined {
  if (typeof s === "number" && Number.isFinite(s)) return Math.max(0, Math.floor(s));
  if (typeof s !== "string" || !s.trim()) return undefined;
  const parts = s.trim().split(":").map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return undefined;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  const note = String(body.note ?? "").trim();
  const tag = String(body.tag ?? "diğer").trim() || "diğer";
  if (!note)
    return NextResponse.json({ ok: false, error: "Not metni zorunlu." }, { status: 400 });

  const vn: VodNote = {
    id: `vn-${Date.now()}`,
    timeSec: parseTime(body.time),
    roundNo: body.roundNo ? Number(body.roundNo) : undefined,
    tag,
    note,
  };

  const ok = updateMatch(id, (m) => {
    m.vodNotes = [...(m.vodNotes ?? []), vn].sort(
      (a, b) => (a.timeSec ?? a.roundNo ?? 0) - (b.timeSec ?? b.roundNo ?? 0)
    );
  });
  if (!ok) return NextResponse.json({ ok: false, error: "Maç bulunamadı." }, { status: 404 });
  return NextResponse.json({ ok: true, note: vn });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const noteId = new URL(req.url).searchParams.get("noteId");
  const ok = updateMatch(id, (m) => {
    m.vodNotes = (m.vodNotes ?? []).filter((n) => n.id !== noteId);
  });
  if (!ok) return NextResponse.json({ ok: false, error: "Maç bulunamadı." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
