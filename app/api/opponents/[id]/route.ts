import { NextResponse } from "next/server";
import { deleteTeam, getTeam } from "@/lib/store";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const team = getTeam(id);
  if (!team || team.kind !== "opponent")
    return NextResponse.json(
      { ok: false, error: "Yalnızca rakip takımlar silinebilir." },
      { status: 400 }
    );
  deleteTeam(id); // maçları da temizler
  return NextResponse.json({ ok: true });
}
