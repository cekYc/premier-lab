// API işleyicilerini sunucu açmadan, doğrudan fonksiyon olarak çağırır.
type Handler<P> = (req: Request, ctx: { params: Promise<P> }) => Promise<Response>;

interface CallOptions {
  id?: string;
  /** Nesne JSON'a çevrilir; metin olduğu gibi gönderilir (bozuk gövde denemek için). */
  body?: unknown;
  query?: string;
}

export interface Reply {
  status: number;
  body: Record<string, unknown>;
}

export async function callRaw<P>(handler: Handler<P>, options: CallOptions = {}): Promise<Response> {
  const { id, body, query = "" } = options;
  const init: RequestInit =
    body === undefined
      ? {}
      : { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) };
  const params = (id === undefined ? {} : { id }) as P;
  return handler(new Request(`http://test.local/api${query}`, init), {
    params: Promise.resolve(params),
  });
}

/** Yanıtı durum kodu ve JSON gövdesi olarak döndürür. */
export async function call<P>(handler: Handler<P>, options?: CallOptions): Promise<Reply> {
  const res = await callRaw(handler, options);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}
