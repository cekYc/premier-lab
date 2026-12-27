// HenrikDev API istemcisi (resmi olmayan Valorant API'si).
// Zaman aşımı, istek sınırı ve hata türleri tek yerde ele alınır.
import type { Region } from "../domain/game";

const BASE_URL = "https://api.henrikdev.xyz/valorant";
const TIMEOUT_MS = 20_000;

export type ApiErrorKind = "auth" | "not-found" | "rate-limit" | "network" | "server" | "format";

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    /** rate-limit için: kaç saniye sonra yeniden denenebilir. */
    readonly retryAfter?: number
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Sıradaki isteklerin de başarısız olacağı hatalar. */
  get stopsSync(): boolean {
    return this.kind === "auth" || this.kind === "rate-limit" || this.kind === "network";
  }
}

export interface PremierTeamHit {
  id: string;
  name: string;
  tag: string;
  affinity?: string;
  division?: number;
}

type Fetch = typeof fetch;

export class HenrikClient {
  constructor(
    private readonly apiKey: string,
    private readonly region: Region,
    private readonly fetchImpl: Fetch = fetch
  ) {}

  /** Ada (ve varsa etikete) göre Premier takımı arar. */
  async searchTeams(name: string, tag?: string): Promise<PremierTeamHit[]> {
    const query = new URLSearchParams({ name });
    if (tag) query.set("tag", tag);
    const data = await this.get(`/v1/premier/search?${query}`);
    return list(data).flatMap((t) => {
      const id = str(t.id);
      const teamName = str(t.name);
      if (!id || !teamName) return [];
      return [
        {
          id,
          name: teamName,
          tag: str(t.tag) ?? "",
          affinity: str(t.affinity)?.toLowerCase(),
          division: typeof t.division === "number" ? t.division : undefined,
        },
      ];
    });
  }

  /** Takımın lig ve playoff maçlarının kimlikleri. */
  async teamMatchIds(premierTeamId: string): Promise<string[]> {
    const data = obj(await this.get(`/v1/premier/${encodeURIComponent(premierTeamId)}/history`));
    const league = list(data.league_matches).map((m) => str(m.id));
    const playoffs = list(data.tournament_matches).flatMap((t) =>
      Array.isArray(t.matches) ? t.matches.map((m) => str(m) ?? str(obj(m).id)) : []
    );
    return unique([...league, ...playoffs]);
  }

  /** Oyuncunun HenrikDev'de kayıtlı Premier maçları (sayfa sayfa). */
  async playerMatchIds(name: string, tag: string, page: number, size = 25): Promise<string[]> {
    const query = new URLSearchParams({ mode: "premier", size: String(size), page: String(page) });
    const path = [this.region, name, tag].map(encodeURIComponent).join("/");
    const data = await this.get(`/v1/stored-matches/${path}?${query}`);
    return unique(list(data).map((m) => str(obj(m.meta).id) ?? str(m.id)));
  }

  /** Oyuncunun güncel Riot adı. */
  async accountName(puuid: string): Promise<{ name: string; tag?: string } | null> {
    const data = obj(await this.get(`/v2/by-puuid/account/${encodeURIComponent(puuid)}`));
    const name = str(data.name);
    return name ? { name, tag: str(data.tag) } : null;
  }

  match(matchId: string): Promise<unknown> {
    return this.get(`/v4/match/${this.region}/${encodeURIComponent(matchId)}`);
  }

  private async get(path: string): Promise<unknown> {
    let res: Response;
    try {
      res = await this.fetchImpl(BASE_URL + path, {
        headers: { Authorization: this.apiKey, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      throw connectionError(e);
    }
    if (!res.ok) throw httpError(res);
    let body: string;
    try {
      body = await res.text();
    } catch (e) {
      throw connectionError(e); // bağlantı, yanıt inerken koptu
    }
    try {
      return obj(JSON.parse(body)).data;
    } catch {
      throw new ApiError("format", "HenrikDev beklenmeyen bir yanıt gönderdi.");
    }
  }
}

const connectionError = (e: unknown): ApiError =>
  new ApiError(
    "network",
    e instanceof Error && e.name === "TimeoutError"
      ? "HenrikDev 20 saniye içinde yanıt vermedi. Biraz sonra yeniden deneyin."
      : "HenrikDev'e ulaşılamadı. İnternet bağlantınızı kontrol edin."
  );

function httpError(res: Response): ApiError {
  if (res.status === 401 || res.status === 403)
    return new ApiError("auth", "API anahtarı kabul edilmedi. Ayarlar sayfasından kontrol edin.");
  if (res.status === 404) return new ApiError("not-found", "Kayıt bulunamadı.");
  if (res.status === 429) {
    const wait = Number(res.headers.get("retry-after") ?? res.headers.get("x-ratelimit-reset"));
    const seconds = Number.isFinite(wait) && wait > 0 ? Math.min(Math.ceil(wait), 600) : 60;
    return new ApiError(
      "rate-limit",
      `HenrikDev istek sınırı doldu. ${seconds} saniye sonra yeniden deneyin.`,
      seconds
    );
  }
  return new ApiError("server", `HenrikDev hata döndürdü (HTTP ${res.status}).`);
}

// Yanıtlar güvenilmez veridir: biçim bozuksa boş değer döner, hata fırlatmaz.
type Dict = Record<string, unknown>;
const obj = (v: unknown): Dict =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Dict) : {};
const list = (v: unknown): Dict[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;
const unique = (ids: (string | undefined)[]): string[] => [
  ...new Set(ids.filter((id): id is string => Boolean(id))),
];
