import { afterEach, describe, expect, test } from "vitest";
import {
  agentRole,
  AGENTS,
  DEFAULT_MAP_POOL,
  divisionLabel,
  guessRole,
  MAP_NAMES,
  siteCount,
} from "@/lib/domain/game";
import { filterBySeason, listSeasons, seasonLabel } from "@/lib/domain/seasons";
import { dayToIso, formatClock, localDay, parseClock, toIso } from "@/lib/domain/time";
import { hasRounds, resultOf } from "@/lib/domain/types";
import { match, round } from "./helpers/match";

describe("sezonlar", () => {
  test.each([
    ["e9a2", "E9 Act 2"],
    ["E9A2", "E9 Act 2"],
    ["e10a3", "V25 Act 3"], // V25, 9. bölümün devamı
    ["e11a6", "V26 Act 6"],
    ["V25: A3", "V25 Act 3"],
    ["V26 Act 1", "V26 Act 1"],
    ["Yaz Kupası", "Yaz Kupası"],
  ])("%s → %s", (season, label) => {
    expect(seasonLabel(season)).toBe(label);
  });

  test("yeniden eskiye sıralanır; harf büyüklüğü ve yazım farkı sırayı bozmaz", () => {
    const seasons = ["e9a3", "E10A2", undefined, "e10a10", "Özel", "V26: A1", "e10a1", "e9a3"];
    expect(listSeasons(seasons.map((season) => match({ season })))).toEqual([
      ...["V26: A1", "e10a10", "E10A2", "e10a1", "e9a3", "Özel"],
    ]);
  });

  test("süzme: sezon seçilmediyse bütün maçlar", () => {
    const matches = [match({ season: "e10a1" }), match({ season: "e10a2" }), match()];
    expect(filterBySeason(matches)).toHaveLength(3);
    expect(filterBySeason(matches, "e10a2")).toEqual([matches[1]]);
  });
});

describe("ajanlar ve roller", () => {
  test("rol tahmini: yarıdan fazlası aynı rolse o rol", () => {
    expect(guessRole(["Jett", "Raze", "Omen"])).toBe("duelist");
    expect(guessRole(["Sova", "KAY/O", "kayo", "Sage"])).toBe("initiator");
  });

  test("tam yarı yarıya, boş ya da tanınmayan listede Flex", () => {
    expect(guessRole(["Jett", "Omen"])).toBe("flex");
    expect(guessRole([])).toBe("flex");
    expect(guessRole([undefined, "Bilinmeyen"])).toBe("flex");
  });

  test("tanınmayan ajan çoğunluğu bozmaz", () => {
    expect(guessRole(["Viper", undefined, "Yeni Ajan", undefined])).toBe("controller");
  });

  test("her ajanın bir rolü var, adlar tekrar etmez", () => {
    expect(new Set(AGENTS).size).toBe(AGENTS.length);
    expect(AGENTS.filter((a) => agentRole(a) === null)).toEqual([]);
    expect(agentRole("Yeni Ajan")).toBeNull();
    expect(agentRole()).toBeNull();
  });
});

describe("haritalar ve ligler", () => {
  test("yalnızca Haven ve Lotus üç bölgelidir", () => {
    expect(MAP_NAMES.filter((m) => siteCount(m) === 3)).toEqual(["Haven", "Lotus"]);
    expect(MAP_NAMES.filter((m) => siteCount(m) !== 3).every((m) => siteCount(m) === 2)).toBe(true);
  });

  test("yazım farkı önemsiz, tanınmayan harita null", () => {
    expect(siteCount("  haven ")).toBe(3);
    expect(siteCount("Yeni Harita")).toBeNull();
    expect(siteCount("")).toBeNull();
  });

  test("başlangıç havuzu bilinen yedi haritadır", () => {
    expect(new Set(DEFAULT_MAP_POOL).size).toBe(7);
    expect(DEFAULT_MAP_POOL.filter((m) => !MAP_NAMES.includes(m))).toEqual([]);
  });

  test.each([
    [1, "Open 1"],
    [6, "Intermediate 1"],
    [15, "Advanced 5"],
    [20, "Elite 5"],
    [21, "Contender"],
    [22, "Invite"],
    [23, null],
    [0, null],
    [undefined, null],
  ])("lig %s → %s", (division, label) => {
    expect(divisionLabel(division)).toBe(label);
  });
});

describe("gün ve saat", () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  test.each(["UTC", "Europe/Istanbul", "America/Los_Angeles", "Asia/Tokyo", "Australia/Sydney"])(
    "%s: gün kaydedilip okununca aynı kalır",
    (tz) => {
      process.env.TZ = tz;
      for (const day of ["2026-01-01", "2024-02-29", "2026-03-29", "2026-10-25", "2026-12-31"])
        expect(localDay(dayToIso(day)!)).toBe(day);
    }
  );

  test("gece yarısından sonraki maç yerel güne yazılır", () => {
    process.env.TZ = "Europe/Istanbul"; // UTC+3
    expect(localDay("2026-11-15T21:30:00.000Z")).toBe("2026-11-16");
    expect(localDay("2026-11-15T20:59:00.000Z")).toBe("2026-11-15");
  });

  test.each(["2026-02-30", "2025-02-29", "2026-13-01", "2026-00-10", "15.11.2026", "2026-1-5", ""])(
    "geçersiz gün %j reddedilir",
    (day) => {
      expect(dayToIso(day)).toBeNull();
    }
  );

  test("Unix saniyesi, milisaniyesi ve ISO metni aynı ana çıkar", () => {
    const iso = "2026-11-15T18:30:00.000Z";
    const ms = Date.UTC(2026, 10, 15, 18, 30);
    expect([toIso(ms), toIso(ms / 1000), toIso(iso)]).toEqual([iso, iso, iso]);
  });

  test.each([[null], [undefined], ["bozuk"], [{}], [true], [Number.NaN], [1e20]])(
    "tarih olmayan %s null döner",
    (value) => {
      expect(toIso(value)).toBeNull();
    }
  );
});

describe("VOD süresi", () => {
  test.each([
    ["12:34", 754],
    ["1:02:03", 3723],
    ["90", 90],
    ["0:00", 0],
    [" 5:07 ", 307],
    ["75:00", 4500],
  ])("%j → %i saniye", (text, seconds) => {
    expect(parseClock(text)).toBe(seconds);
  });

  test.each(["", "  ", "abc", "1:60", "1:75:00", "1:2:3:4", "-1:30", "1:-5", "1.5", "1:", ":30", "12:3a"])(
    "%j geçersizdir",
    (text) => {
      expect(parseClock(text)).toBeNull();
    }
  );

  test.each([
    [0, "0:00"],
    [307, "5:07"],
    [3599, "59:59"],
    [3723, "1:02:03"],
  ])("%i saniye %s yazılır ve geri okunur", (seconds, text) => {
    expect(formatClock(seconds)).toBe(text);
    expect(parseClock(text)).toBe(seconds);
  });
});

test("sonuç skordan, round dökümü listeden anlaşılır", () => {
  expect([resultOf(13, 7), resultOf(7, 13), resultOf(12, 12)]).toEqual(["win", "loss", "draw"]);
  expect([hasRounds({}), hasRounds({ rounds: [] }), hasRounds({ rounds: [round(1)] })]).toEqual([
    ...[false, false, true],
  ]);
});
