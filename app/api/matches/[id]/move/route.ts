import { NextResponse } from "next/server";
import { moveMatch } from "@/lib/store";

// Aynı gün oynanan maçların gün içi sırasını değiştirir (liste + form eğrisi).
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { direction } = await req.json();
  if (direction !== "up" && direction !== "down")
    return NextResponse.json({ ok: false, error: "direction: up | down" }, { status: 400 });

  const res = moveMatch(id, direction);
  if (!res.ok) return NextResponse.json({ ok: false, error: res.reason }, { status: 400 });
  return NextResponse.json({ ok: true });
}
