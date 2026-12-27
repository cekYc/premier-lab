import { z } from "zod";
import { HttpError, notFound, readBody, route } from "@/lib/server/http";
import { moveMatch } from "@/lib/server/store";

const body = z.object({
  direction: z.enum(["later", "earlier"], { error: "Yön geçersiz." }),
});

/** Aynı gün oynanan maçların sırasını düzeltir. */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const { direction } = await readBody(req, body);
  const outcome = moveMatch(id, direction);
  if (outcome === "missing") throw notFound("Maç");
  if (outcome === "edge")
    throw new HttpError(409, "Bu yönde aynı güne ait başka maç yok. Gün için maçı düzenleyin.");
  return {};
});
