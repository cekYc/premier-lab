// API uçlarının ortak kabuğu: gövde doğrulama ve her durumda JSON hata yanıtı.
import { NextResponse } from "next/server";
import type { z } from "zod";
import { ApiError } from "../henrikdev/client";
import { CorruptDatabaseError } from "./store";
import { SyncError } from "./sync";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} bulunamadı.`);

type Context<P> = { params: Promise<P> };

/** İşleyicinin döndürdüğü nesne `{ ok: true, ... }` olarak gönderilir. */
export function route<P = Record<string, never>>(
  handler: (req: Request, params: P) => Promise<object | NextResponse | void>
) {
  return async (req: Request, ctx: Context<P>): Promise<NextResponse> => {
    try {
      const result = await handler(req, await ctx.params);
      return result instanceof NextResponse ? result : NextResponse.json({ ok: true, ...result });
    } catch (e) {
      const { status, message } = describe(e);
      return NextResponse.json({ ok: false, error: message }, { status });
    }
  };
}

function describe(e: unknown): { status: number; message: string } {
  if (e instanceof HttpError) return { status: e.status, message: e.message };
  if (e instanceof SyncError) return { status: 422, message: e.message };
  if (e instanceof ApiError)
    return { status: e.kind === "rate-limit" ? 429 : 502, message: e.message };
  if (e instanceof CorruptDatabaseError) return { status: 500, message: e.message };
  console.error(e);
  return { status: 500, message: "Beklenmeyen bir hata oluştu. Ayrıntı sunucu penceresinde." };
}

export async function readBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.output<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "İstek okunamadı.");
  }
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const { path, message } = parsed.error.issues[0];
  const who = path.length > 2 ? rowName(raw, path) : null;
  throw new HttpError(400, who ? `${who}: ${message}` : message);
}

/** Hata bir listedeki satırdaysa (ör. oyuncu tablosu) o satırın adı. */
function rowName(raw: unknown, path: readonly PropertyKey[]): string | null {
  const [list, index] = path;
  const row = (raw as Record<PropertyKey, Record<PropertyKey, { name?: unknown }>>)[list]?.[index];
  return typeof row?.name === "string" && row.name.trim() ? row.name.trim() : null;
}
