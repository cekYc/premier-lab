import { NextResponse } from "next/server";
import { readDB } from "@/lib/store";

// Tüm veriyi JSON dosyası olarak indirir — takım verinizin yedeği.
export async function GET() {
  const db = readDB();
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(db, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="premier-lab-yedek-${stamp}.json"`,
    },
  });
}
