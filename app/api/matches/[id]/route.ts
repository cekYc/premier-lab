import { HttpError, notFound, readBody, route } from "@/lib/server/http";
import { matchInput, matchPatch } from "@/lib/server/input";
import { deleteMatch, getMatch, getTeam, isEditable, updateMatch } from "@/lib/server/store";
import { localDay } from "@/lib/domain/time";
import { resultOf } from "@/lib/domain/types";

type Params = { id: string };

/** Elle girilmiş maçı düzenler. Formda olmayan alanlar ve eski oyuncular korunur. */
export const PUT = route<Params>(async (req, { id }) => {
  const { statRows, teamId, date, ...input } = await readBody(req, matchInput);
  const match = getMatch(id);
  if (!match || match.teamId !== teamId) throw notFound("Maç");
  if (!isEditable(match))
    throw new HttpError(409, "Round dökümü olan maçlar özet formuyla düzenlenemez.");

  const allowed = new Set([
    ...(getTeam(teamId)?.players.map((p) => p.id) ?? []),
    ...match.playerStats.map((s) => s.playerId),
  ]);
  if (statRows.some((r) => r.stats && !allowed.has(r.playerId)))
    throw new HttpError(400, "Kadro değişmiş. Sayfayı yenileyip yeniden deneyin.");

  const shown = new Set(statRows.map((r) => r.playerId));
  updateMatch(id, (m) => {
    const before = new Map(m.playerStats.map((s) => [s.playerId, s]));
    Object.assign(m, input, {
      result: resultOf(input.roundsWon, input.roundsLost),
      date: localDay(m.date) === localDay(date) ? m.date : date,
      playerStats: [
        ...statRows.flatMap((r) => (r.stats ? [{ ...before.get(r.playerId), ...r.stats }] : [])),
        ...m.playerStats.filter((s) => !shown.has(s.playerId)),
      ],
    });
  });
  return { id };
});

export const PATCH = route<Params>(async (req, { id }) => {
  const patch = await readBody(req, matchPatch);
  const updated = updateMatch(id, (m) => {
    if (patch.vodUrl !== undefined) m.vodUrl = patch.vodUrl ?? undefined;
    if (patch.notes !== undefined) m.notes = patch.notes ?? undefined;
  });
  if (!updated) throw notFound("Maç");
  return { vodUrl: updated.vodUrl ?? null };
});

export const DELETE = route<Params>(async (_req, { id }) => {
  if (!deleteMatch(id)) throw notFound("Maç");
  return {};
});
