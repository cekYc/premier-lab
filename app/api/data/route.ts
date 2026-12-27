import { NextResponse } from "next/server";
import { HttpError, route } from "@/lib/server/http";
import { integrityProblem, parseDatabase } from "@/lib/server/schema";
import { clearDb, readDb, replaceDb } from "@/lib/server/store";
import { localDay } from "@/lib/domain/time";

/** Bütün takımları ve maçları yedek dosyası olarak indirir. */
export const GET = route(async () => {
  const day = localDay(new Date().toISOString());
  return new NextResponse(JSON.stringify(readDb(), null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="premier-lab-yedek-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
});

/** Yedek dosyasını geri yükler. Dosya önce doğrulanır, mevcut veri yedeklenir. */
export const PUT = route(async (req) => {
  const raw: unknown = await req.json().catch(() => {
    throw new HttpError(400, "Dosya geçerli bir JSON değil.");
  });
  const parsed = parseDatabase(raw);
  if (!parsed.ok)
    throw new HttpError(400, `Bu dosya geçerli bir Premier Lab yedeği değil (${parsed.error}).`);
  const problem = integrityProblem(parsed.db);
  if (problem) throw new HttpError(400, `Yedek dosyası tutarsız: ${problem}.`);
  replaceDb(parsed.db);
  return { teams: parsed.db.teams.length, matches: parsed.db.matches.length };
});

/** Her şeyi siler; önce yedek alınır. */
export const DELETE = route(async () => ({ backup: clearDb() }));
