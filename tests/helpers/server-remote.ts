// Sahte HenrikDev: v4 maç yanıtları ve ağa çıkmayan istemci.
import { ApiError, type HenrikClient, type PremierTeamHit } from "@/lib/henrikdev/client";
import { localIso } from "./server-builders";

export interface RemotePlayer {
  puuid: string;
  name?: string;
  tag?: string;
  agent?: string;
}

interface RemoteTeam {
  id?: string;
  name: string;
  tag: string;
}

interface RemoteOptions {
  date?: string;
  map?: string;
  us?: RemoteTeam;
  them?: RemoteTeam;
  players?: RemotePlayer[];
  enemies?: RemotePlayer[];
}

export const US: RemoteTeam = { id: "pt-kuzey", name: "Kuzey Ekibi", tag: "KZY" };
export const THEM: RemoteTeam = { id: "pt-guney", name: "Güney Ekibi", tag: "GNY" };

/** Her rolden birer ajan oynayan beş uydurma oyuncu. */
export const SQUAD: RemotePlayer[] = [
  { puuid: "u1", name: "Doruk", tag: "K1", agent: "Jett" },
  { puuid: "u2", name: "Poyraz", tag: "K2", agent: "Sova" },
  { puuid: "u3", name: "Lodos", tag: "K3", agent: "Omen" },
  { puuid: "u4", name: "Karayel", tag: "K4", agent: "Cypher" },
  { puuid: "u5", name: "Meltem", tag: "K5", agent: "Raze" },
];

const ENEMIES: RemotePlayer[] = ["e1", "e2", "e3", "e4", "e5"].map((puuid) => ({
  puuid,
  name: `Rakip ${puuid}`,
  tag: "G0",
  agent: "Sage",
}));

const playerOf = (team: string) => (p: RemotePlayer) => ({
  puuid: p.puuid,
  name: p.name ?? "",
  tag: p.tag ?? "",
  team_id: team,
  agent: { name: p.agent ?? "Jett" },
  stats: { score: 4000, kills: 15, deaths: 14, assists: 4, headshots: 10, bodyshots: 25, legshots: 5 },
});

/** Bizim takımın (Red) 13-7 kazandığı v4 maç yanıtı. */
export function remoteMatch(id: string, options: RemoteOptions = {}): unknown {
  const { us = US, them = THEM, players = SQUAD, enemies = ENEMIES } = options;
  const winners = Array.from({ length: 20 }, (_, i) => (i < 13 ? "Red" : "Blue"));
  return {
    metadata: {
      match_id: id,
      map: { name: options.map ?? "Ascent" },
      started_at: options.date ?? localIso("2026-03-14", "18:00"),
      is_completed: true,
      season: { short: "e11a2" },
      queue: { id: "premier" },
    },
    players: [...players.map(playerOf("Red")), ...enemies.map(playerOf("Blue"))],
    teams: [
      { team_id: "Red", rounds: { won: 13, lost: 7 }, won: true, premier_roster: us },
      { team_id: "Blue", rounds: { won: 7, lost: 13 }, won: false, premier_roster: them },
    ],
    rounds: winners.map((winning_team) => ({ result: "Elimination", winning_team, stats: [] })),
    kills: [],
  };
}

type Answer<T> = T | Error | (() => T);

function give<T>(answer: Answer<T> | undefined): T {
  const value = typeof answer === "function" ? (answer as () => T)() : answer;
  if (value === undefined) throw new ApiError("not-found", "Kayıt bulunamadı.");
  if (value instanceof Error) throw value;
  return value;
}

/** Hazırlanmış yanıtları veren istemci. Hazırlanmayan her kayıt "bulunamadı" hatasıdır. */
export class FakeHenrik {
  hits: Answer<PremierTeamHit[]> = [];
  /** Premier takım kimliği → maç kimlikleri. */
  history: Record<string, Answer<string[]>> = {};
  /** Oyuncu taramasının sayfaları. */
  pages: Answer<string[]>[] = [];
  matches: Record<string, Answer<unknown>> = {};
  accounts: Record<string, Answer<{ name: string; tag?: string }>> = {};
  /** Yapılan istekler, sırayla. */
  calls: string[] = [];

  async searchTeams(): Promise<PremierTeamHit[]> {
    return give(this.hits);
  }
  async teamMatchIds(teamId: string): Promise<string[]> {
    this.calls.push(`history:${teamId}`);
    return give(this.history[teamId]);
  }
  async playerMatchIds(_name: string, _tag: string, page: number): Promise<string[]> {
    this.calls.push(`page:${page}`);
    return give(this.pages[page - 1] ?? []);
  }
  async accountName(puuid: string): Promise<{ name: string; tag?: string }> {
    this.calls.push(`account:${puuid}`);
    return give(this.accounts[puuid]);
  }
  async match(id: string): Promise<unknown> {
    this.calls.push(`match:${id}`);
    return give(this.matches[id]);
  }

  /** İndirilen maçların kimlikleri, sırayla. */
  get downloaded(): string[] {
    return this.calls.filter((c) => c.startsWith("match:")).map((c) => c.slice(6));
  }
  get client(): HenrikClient {
    return this as unknown as HenrikClient;
  }
}

/** Geçmişinde verilen maçlar olan sahte istemci. */
export function fakeHistory(matches: Record<string, Answer<unknown>>): FakeHenrik {
  const fake = new FakeHenrik();
  fake.matches = matches;
  fake.history = { [US.id!]: Object.keys(matches) };
  return fake;
}
