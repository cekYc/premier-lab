import { NextResponse } from "next/server";
import { rememberTeam } from "@/lib/server/active-team";
import { notFound, route } from "@/lib/server/http";
import { getTeam } from "@/lib/server/store";

export const POST = route<{ id: string }>(async (_req, { id }) => {
  if (getTeam(id)?.kind !== "own") throw notFound("Takım");
  return rememberTeam(NextResponse.json({ ok: true }), id);
});
