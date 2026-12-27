import { HttpError, notFound, readBody, route } from "@/lib/server/http";
import { noteInput } from "@/lib/server/input";
import { MAX_VOD_NOTES } from "@/lib/server/schema";
import { getMatch, newId, updateMatch } from "@/lib/server/store";
import type { VodNote } from "@/lib/domain/types";

type Params = { id: string };

/** Önce zamanı bilinenler (zamana göre), sonra yalnızca round'u bilinenler. */
const byMoment = (a: VodNote, b: VodNote) =>
  (a.timeSec ?? Infinity) - (b.timeSec ?? Infinity) || (a.roundNo ?? 999) - (b.roundNo ?? 999) || 0;

export const POST = route<Params>(async (req, { id }) => {
  const { time, ...input } = await readBody(req, noteInput);
  if ((getMatch(id)?.vodNotes?.length ?? 0) >= MAX_VOD_NOTES)
    throw new HttpError(409, `Bir maça en fazla ${MAX_VOD_NOTES} not eklenebilir.`);
  const note: VodNote = { id: newId("note"), timeSec: time, ...input };
  const updated = updateMatch(id, (m) => {
    m.vodNotes = [...(m.vodNotes ?? []), note].sort(byMoment);
  });
  if (!updated) throw notFound("Maç");
  return { note };
});

export const DELETE = route<Params>(async (req, { id }) => {
  const noteId = new URL(req.url).searchParams.get("noteId");
  const updated = updateMatch(id, (m) => {
    m.vodNotes = (m.vodNotes ?? []).filter((n) => n.id !== noteId);
  });
  if (!updated) throw notFound("Maç");
  return {};
});
