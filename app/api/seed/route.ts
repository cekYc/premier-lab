import { NextResponse } from "next/server";
import { buildSeedDB } from "@/lib/seed";
import { backupDB, resetDB } from "@/lib/store";

export async function POST() {
  backupDB(); // gerçek veri varsa üzerine yazmadan önce yedekle
  resetDB(buildSeedDB());
  return NextResponse.json({ ok: true });
}
