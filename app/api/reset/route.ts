import { NextResponse } from "next/server";
import { backupDB, resetDB } from "@/lib/store";

// Temiz başlangıç: mevcut veriyi yedekleyip her şeyi siler.
export async function POST() {
  const backup = backupDB();
  resetDB({ teams: [], matches: [] });
  return NextResponse.json({ ok: true, backup });
}
