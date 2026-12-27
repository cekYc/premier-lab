import { describe, expect, test } from "vitest";
import type { Player, Team } from "@/lib/domain/types";
import { teamInput } from "@/lib/server/input";
import { applyTeamInput } from "@/lib/server/teams";
import { buildPlayer, buildTeam } from "./helpers/server-builders";

const DORUK = buildPlayer({ id: "pl-1", puuid: "u1", name: "Doruk", tag: "K1", roleGuessed: true });
const LODOS = buildPlayer({ id: "pl-2", puuid: "u2", name: "Lodos", role: "controller" });

const EXISTING = buildTeam({
  tag: "KZY",
  premierName: "Kuzey Ekibi",
  premierTag: "KZY",
  ignoredMatches: ["silinen"],
  scanCache: ["baska-takim"],
  failedMatches: { bozuk: 2 },
  players: [DORUK, LODOS],
});

/** Formun oyuncu satırı: puuid gibi gizli alanlar gönderilmez. */
const rowOf = (p: Player) => ({ id: p.id, name: p.name, tag: p.tag, role: p.role, agentPool: p.agentPool });

/** Takım formunu açıldığı hâliyle, `over` değişiklikleriyle kaydeder. */
function saveForm(over: Record<string, unknown> = {}, existing: Team | null = EXISTING): Team {
  const form = {
    name: EXISTING.name,
    tag: EXISTING.tag,
    premierName: EXISTING.premierName,
    premierTag: EXISTING.premierTag,
    players: EXISTING.players.map(rowOf),
    ...over,
  };
  return applyTeamInput(existing, teamInput.parse(form));
}

describe("yeni takım", () => {
  test("kimlikler üretilir, takım kullanıcının kendi takımıdır", () => {
    const team = saveForm({ players: [{ name: "Meltem", role: "flex" }] }, null);
    expect(team).toMatchObject({
      kind: "own",
      name: "Kuzey Ekibi",
      premierName: "Kuzey Ekibi",
      premierTag: "KZY",
      players: [{ name: "Meltem", role: "flex", agentPool: [] }],
    });
    expect(team.id).toBeTruthy();
    expect(team.players[0].id).toBeTruthy();
  });
});

describe("var olan takımı kaydetme", () => {
  test("hiçbir şey değişmediyse kayıt aynı kalır", () => {
    expect(saveForm()).toEqual(EXISTING);
  });

  test("Premier adı ve etiketi formdan gelir", () => {
    const team = saveForm({ premierName: "Yeni Ekip", premierTag: "#YNI" });
    expect(team).toMatchObject({ premierName: "Yeni Ekip", premierTag: "YNI", name: "Kuzey Ekibi" });
    expect(saveForm({ premierName: "", premierTag: "" }).premierName).toBeUndefined();
  });

  test("rakip kaydı rakip kalır", () => {
    expect(saveForm({}, { ...EXISTING, kind: "opponent" }).kind).toBe("opponent");
  });

  test("Premier kimliği değişince tarama sonuçları sıfırlanır, silinen maçlar hatırlanır", () => {
    for (const change of [{ premierName: "Yeni Ekip" }, { premierTag: "YNI" }]) {
      const team = saveForm(change);
      expect(team.scanCache).toBeUndefined();
      expect(team.failedMatches).toBeUndefined();
      expect(team.ignoredMatches).toEqual(["silinen"]);
    }
  });

  test("Premier adı yokken takım adının düzeltilmesi de tarama sonuçlarını sıfırlar", () => {
    const existing = { ...EXISTING, name: "Kuzy Ekibi", premierName: undefined, premierTag: undefined };
    const team = saveForm({ name: "Kuzey Ekibi", premierName: "", premierTag: "" }, existing);
    expect(team.scanCache).toBeUndefined();
  });
});

describe("kadro", () => {
  const ids = (team: Team) => team.players.map((p) => p.id);

  test("oyuncunun Riot kimliği korunur, düzenlenen alanlar değişir", () => {
    const team = saveForm({ players: [{ ...rowOf(DORUK), name: "Doruk Yeni", tag: "#K9" }, rowOf(LODOS)] });
    expect(team.players[0]).toMatchObject({ id: "pl-1", puuid: "u1", name: "Doruk Yeni", tag: "K9" });
  });

  test("form açıkken senkronun eklediği oyuncu silinmez", () => {
    const synced = buildPlayer({ id: "pl-3", puuid: "u3", name: "Meltem" });
    const team = saveForm({}, { ...EXISTING, players: [DORUK, LODOS, synced] });
    expect(ids(team)).toEqual(["pl-1", "pl-2", "pl-3"]);
    expect(team.players[2]).toEqual(synced);
  });

  test("yalnızca silindiği bildirilen oyuncu çıkar", () => {
    expect(ids(saveForm({ players: [rowOf(DORUK)] }))).toEqual(["pl-1", "pl-2"]);
    expect(ids(saveForm({ players: [rowOf(DORUK)], removedPlayerIds: ["pl-2"] }))).toEqual(["pl-1"]);
  });

  test("oyuncu listesi gönderilmezse kadro değişmez", () => {
    expect(saveForm({ players: undefined }).players).toEqual(EXISTING.players);
  });

  test("tanınmayan kimlikle gelen satır yeni oyuncudur", () => {
    const team = saveForm({ players: [{ id: "uydurma", name: "Meltem", role: "sentinel" }] });
    const added = team.players.find((p) => p.name === "Meltem")!;
    expect(added.id).not.toBe("uydurma");
    expect(added.puuid).toBeUndefined();
    expect(team.players).toHaveLength(3);
  });

  test("rol değişince tahmin olmaktan çıkar, değişmezse tahmin kalır", () => {
    const changed = saveForm({ players: [{ ...rowOf(DORUK), role: "sentinel" }, rowOf(LODOS)] });
    expect(changed.players[0].role).toBe("sentinel");
    expect(changed.players[0].roleGuessed).toBeUndefined();
    expect(saveForm().players[0].roleGuessed).toBe(true);
    expect(saveForm().players[1].roleGuessed).toBeUndefined();
  });

  test("ajan havuzunda tekrar olmaz", () => {
    const team = saveForm({ players: [{ ...rowOf(DORUK), agentPool: ["Jett", "Raze", "Jett"] }] });
    expect(team.players[0].agentPool).toEqual(["Jett", "Raze"]);
  });

  test("var olan kaydın kendisi değiştirilmez", () => {
    const before = structuredClone(EXISTING);
    saveForm({ name: "Başka", players: [{ ...rowOf(DORUK), name: "Başka" }], removedPlayerIds: ["pl-2"] });
    expect(EXISTING).toEqual(before);
  });
});
