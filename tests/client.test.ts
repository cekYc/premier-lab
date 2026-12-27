import { describe, expect, test } from "vitest";
import { ApiError, HenrikClient } from "@/lib/henrikdev/client";

const KEY = "HDEV-uydurma-anahtar";

/** Verilen yanıtı döndüren sahte ağ; yapılan istekleri kaydeder. */
function fakeNetwork(respond: () => Response | Promise<Response>) {
  const requests: { url: URL; headers: Headers }[] = [];
  const fakeFetch = async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(url)), headers: new Headers(init?.headers) });
    return respond();
  };
  return { requests, client: new HenrikClient(KEY, "eu", fakeFetch as typeof fetch) };
}

const withData = (data: unknown) => fakeNetwork(() => Response.json({ status: 200, data }));

const withStatus = (status: number, headers: Record<string, string> = {}) =>
  fakeNetwork(() => new Response('{"errors":[]}', { status, headers })).client;

/** İsteğin fırlattığı hata. */
async function failure(client: HenrikClient): Promise<ApiError> {
  const error = await client.match("k1").then(
    () => null,
    (e: unknown) => e
  );
  if (!(error instanceof ApiError)) throw new Error(`ApiError bekleniyordu: ${String(error)}`);
  return error;
}

describe("istek", () => {
  test("anahtar başlıkta olduğu gibi gider, adrese yazılmaz", async () => {
    const { client, requests } = withData({});
    await client.match("k1");
    expect(requests[0].headers.get("authorization")).toBe(KEY);
    expect(requests[0].url.href).toBe("https://api.henrikdev.xyz/valorant/v4/match/eu/k1");
  });

  test("takım aramasında boşluk ve # adresi bozmaz", async () => {
    const { client, requests } = withData([]);
    await client.searchTeams("Kuzey & #1 Ekibi", "K#Y");
    await client.searchTeams("Güney");
    const [first, second] = requests.map((r) => r.url);
    expect(first.pathname).toBe("/valorant/v1/premier/search");
    expect(first.hash).toBe("");
    expect([...first.searchParams]).toEqual([["name", "Kuzey & #1 Ekibi"], ["tag", "K#Y"]]);
    expect([...second.searchParams]).toEqual([["name", "Güney"]]);
  });

  test("oyuncu adındaki boşluk, # ve / yolu bozmaz", async () => {
    const { client, requests } = withData([]);
    await client.playerMatchIds("Uzun Ad/#1", "T R", 3);
    const { url } = requests[0];
    expect(url.pathname).toBe("/valorant/v1/stored-matches/eu/Uzun%20Ad%2F%231/T%20R");
    expect(url.searchParams.get("mode")).toBe("premier");
    expect(url.searchParams.get("page")).toBe("3");
    expect(url.hash).toBe("");
  });
});

describe("hata yanıtları", () => {
  test.each([
    [401, "auth", true],
    [403, "auth", true],
    [404, "not-found", false],
    [429, "rate-limit", true],
    [500, "server", false],
    [503, "server", false],
  ] as const)("HTTP %i → %s", async (status, kind, stops) => {
    const error = await failure(withStatus(status));
    expect(error.kind).toBe(kind);
    expect(error.stopsSync).toBe(stops);
    expect(error.message).not.toContain(KEY);
  });

  test.each([
    ["retry-after", { "retry-after": "17" }, 17],
    ["x-ratelimit-reset", { "x-ratelimit-reset": "42" }, 42],
    ["ikisi birden: retry-after geçerli", { "retry-after": "5", "x-ratelimit-reset": "42" }, 5],
    ["küsurat yukarı yuvarlanır", { "retry-after": "1.2" }, 2],
    ["hiçbiri", {}, 60],
    ["tarih biçimi", { "retry-after": "Sat, 14 Mar 2026 10:00:00 GMT" }, 60],
    ["negatif değer", { "retry-after": "-3" }, 60],
  ])("istek sınırında bekleme süresi: %s", async (_name, headers, seconds) => {
    const error = await failure(withStatus(429, headers as Record<string, string>));
    expect(error.retryAfter).toBe(seconds);
    expect(error.message).toContain(`${seconds} saniye`);
  });

  test("bağlantı yoksa ağ hatası", async () => {
    const { client } = fakeNetwork(() => Promise.reject(new TypeError("fetch failed")));
    expect(await failure(client)).toMatchObject({
      kind: "network",
      message: expect.stringContaining("ulaşılamadı"),
    });
  });

  test("zaman aşımı ayrı anlatılır", async () => {
    const { client } = fakeNetwork(() => Promise.reject(new DOMException("süre doldu", "TimeoutError")));
    expect(await failure(client)).toMatchObject({
      kind: "network",
      message: expect.stringContaining("yanıt vermedi"),
    });
  });

  test.each([
    ["HTML sayfası", "<!doctype html><title>Bakım</title>"],
    ["yarım JSON", '{"data":['],
    ["boş gövde", ""],
  ])("%s biçim hatasıdır", async (_name, body) => {
    const { client } = fakeNetwork(() => new Response(body, { status: 200 }));
    expect((await failure(client)).kind).toBe("format");
  });

  test("yanıt gövdesi inerken dolan süre de ağ hatasıdır", async () => {
    const { client } = fakeNetwork(() => {
      const body = new ReadableStream({
        start: (stream) => stream.error(new DOMException("süre doldu", "TimeoutError")),
      });
      return new Response(body, { status: 200 });
    });
    expect((await failure(client)).kind).toBe("network");
  });
});

describe("yanıtları okuma", () => {
  test("takım araması: eksik kayıtlar atlanır, bölge küçük harfe çevrilir", async () => {
    const { client } = withData([
      { id: "pt-1", name: " Kuzey ", tag: "KZY", affinity: "EU", division: 7 },
      { id: "pt-2", name: "Güney" },
      { id: "pt-3" },
      { name: "Kimliksiz" },
      null,
    ]);
    expect(await client.searchTeams("Kuzey")).toEqual([
      { id: "pt-1", name: "Kuzey", tag: "KZY", affinity: "eu", division: 7 },
      { id: "pt-2", name: "Güney", tag: "", affinity: undefined, division: undefined },
    ]);
  });

  test("lig ve turnuva maçları birleşir, tekrar eden bir kez sayılır", async () => {
    const { client, requests } = withData({
      league_matches: [{ id: "k1" }, { id: "k2" }, { id: null }],
      tournament_matches: [
        { tournament_id: "t1", matches: ["k3", "k2"] },
        { tournament_id: "t2", matches: [{ id: "k4" }] },
        { tournament_id: "t3" },
      ],
    });
    expect(await client.teamMatchIds("pt/1")).toEqual(["k1", "k2", "k3", "k4"]);
    expect(requests[0].url.pathname).toBe("/valorant/v1/premier/pt%2F1/history");
  });

  test("oyuncu geçmişindeki maç kimlikleri", async () => {
    const { client } = withData([{ meta: { id: "k1" } }, { id: "k2" }, { meta: { id: "k1" } }, {}]);
    expect(await client.playerMatchIds("Doruk", "K1", 1)).toEqual(["k1", "k2"]);
  });

  test("hesap adı; adsız hesap null", async () => {
    expect(await withData({ name: "Doruk", tag: "K1" }).client.accountName("u1")).toEqual({
      name: "Doruk",
      tag: "K1",
    });
    expect(await withData({ name: "", tag: "" }).client.accountName("u1")).toBeNull();
  });

  test.each([null, undefined, "metin", 5, {}, []])("biçimi bozuk veri boş liste sayılır: %o", async (data) => {
    const { client } = withData(data);
    expect(await client.searchTeams("Kuzey")).toEqual([]);
    expect(await client.teamMatchIds("pt-1")).toEqual([]);
    expect(await client.playerMatchIds("Doruk", "K1", 1)).toEqual([]);
    expect(await client.accountName("u1")).toBeNull();
  });
});
