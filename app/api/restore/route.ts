import { NextResponse } from "next/server";
import { backupDB, resetDB } from "@/lib/store";
import { DB } from "@/lib/types";

// Dışa aktarılmış yedeği geri yükler. Mevcut veri önce otomatik yedeklenir.
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Geçersiz JSON dosyası." }, { status: 400 });
  }

  const db = body as DB;
  if (!db || !Array.isArray(db.teams) || !Array.isArray(db.matches))
    return NextResponse.json(
      { ok: false, error: "Bu bir Premier Lab yedeği değil (teams/matches alanları yok)." },
      { status: 400 }
    );

  backupDB();
  resetDB({ teams: db.teams, matches: db.matches });
  return NextResponse.json({
    ok: true,
    teams: db.teams.length,
    matches: db.matches.length,
  });
}
