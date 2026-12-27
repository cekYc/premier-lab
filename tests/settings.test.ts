import { describe, expect, test } from "vitest";
import { DEFAULT_MAP_POOL } from "@/lib/domain/game";
import { maskKey, readSettings, updateSettings } from "@/lib/server/settings";
import { readDb, saveTeam } from "@/lib/server/store";
import { buildTeam } from "./helpers/server-builders";
import { readRaw, isolateStorage, writeRaw } from "./helpers/server-storage";

isolateStorage();

const DEFAULTS = {
  apiKey: undefined,
  apiKeyFromEnv: false,
  region: "eu",
  mapPool: DEFAULT_MAP_POOL,
};

describe("ayarları okuma", () => {
  test("dosya yoksa varsayılanlar", () => {
    expect(readSettings()).toEqual(DEFAULTS);
  });

  test.each(["{bozuk", "", "null", "[]", '"metin"'])("bozuk dosya varsayılana döner: %s", (content) => {
    writeRaw("settings.json", content);
    expect(readSettings()).toEqual(DEFAULTS);
  });

  test("tek alan bozuksa diğerleri korunur", () => {
    writeRaw("settings.json", '{"henrikApiKey":"HDEV-1234","region":"mars","mapPool":[]}');
    expect(readSettings()).toEqual({ ...DEFAULTS, apiKey: "HDEV-1234" });
  });
});

describe("ayarları değiştirme", () => {
  test("yalnızca gönderilen alan değişir", () => {
    updateSettings({ apiKey: "HDEV-1234", region: "na", mapPool: ["Bind"] });
    updateSettings({ region: "ap" });
    expect(readSettings()).toEqual({
      apiKey: "HDEV-1234",
      apiKeyFromEnv: false,
      region: "ap",
      mapPool: ["Bind"],
    });
  });

  test("boş anahtar mevcut olanı değiştirmez, null siler", () => {
    updateSettings({ apiKey: "HDEV-1234" });
    updateSettings({ apiKey: "" });
    updateSettings({ apiKey: undefined });
    expect(readSettings().apiKey).toBe("HDEV-1234");
    updateSettings({ apiKey: null });
    expect(readSettings().apiKey).toBeUndefined();
  });
});

describe("API anahtarı", () => {
  test("kayıt yoksa ortam değişkeni kullanılır, varsa kayıtlı olan geçerlidir", () => {
    process.env.HENRIKDEV_API_KEY = " HDEV-ORTAM ";
    expect(readSettings()).toMatchObject({ apiKey: "HDEV-ORTAM", apiKeyFromEnv: true });
    updateSettings({ apiKey: "HDEV-KAYITLI" });
    expect(readSettings()).toMatchObject({ apiKey: "HDEV-KAYITLI", apiKeyFromEnv: false });
    updateSettings({ apiKey: null });
    expect(readSettings()).toMatchObject({ apiKey: "HDEV-ORTAM", apiKeyFromEnv: true });
  });

  test("boş ortam değişkeni anahtar sayılmaz", () => {
    process.env.HENRIKDEV_API_KEY = "  ";
    expect(readSettings()).toEqual(DEFAULTS);
  });

  test("takım verisinin olduğu dosyaya yazılmaz", () => {
    saveTeam(buildTeam());
    updateSettings({ apiKey: "HDEV-1234" });
    expect(readRaw("db.json")).not.toContain("HDEV-1234");
    expect(JSON.stringify(readDb())).not.toContain("HDEV-1234");
  });

  test("arayüze yalnızca son dört karakteri gider", () => {
    expect(maskKey("HDEV-gizli-anahtar-9f3c")).toBe("••••9f3c");
    expect(maskKey(undefined)).toBeNull();
    expect(maskKey("")).toBeNull();
  });
});
