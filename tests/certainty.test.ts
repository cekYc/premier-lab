import { describe, expect, test } from "vitest";
import { confirmed, type Certainty, type Check } from "@/lib/analysis/certainty";

/** p değerleri verilen denetimler; bulgu olarak sıra numarasını döndürür. */
const checks = (...pValues: number[]): Check<{ i: number; certainty: Certainty }>[] =>
  pValues.map((p, i) => ({ probability: 1 - p, matches: 10, build: (certainty) => ({ i, certainty }) }));

const summary = (list: { i: number; certainty: Certainty }[]) =>
  Object.fromEntries(list.map((x) => [x.i, x.certainty]));

describe("çoklu denetim düzeltmesi", () => {
  test("tek denetimde düzeyler doğrudan paylardır", () => {
    expect(summary(confirmed(checks(0.019)))).toEqual({ 0: "yüksek" });
    expect(summary(confirmed(checks(0.04)))).toEqual({ 0: "orta" });
    expect(confirmed(checks(0.06))).toEqual([]);
  });

  test("denetim sayısı arttıkça eşik sıkılaşır", () => {
    // 20 denetimde en küçük p için sınırlar: 0,001 / 0,005 / 0,025
    const others = Array<number>(19).fill(0.9);
    expect(summary(confirmed(checks(0.0009, ...others)))).toEqual({ 0: "yüksek" });
    expect(summary(confirmed(checks(0.0049, ...others)))).toEqual({ 0: "orta" });
    expect(summary(confirmed(checks(0.024, ...others)))).toEqual({ 0: "düşük" });
    expect(confirmed(checks(0.026, ...others))).toEqual([]);
  });

  test("birlikte küçük olan p değerleri birbirini destekler", () => {
    // 4 denetim, pay 0,1: sınırlar 0,025 / 0,05 / 0,075 / 0,1. Üçüncüsü geçtiği için ilk üçü de geçer.
    expect(summary(confirmed(checks(0.03, 0.045, 0.04, 0.9)))).toEqual({ 0: "orta", 1: "orta", 2: "orta" });
  });

  test("küçük sapmalar gösterilmez ama denetim sayısına girer", () => {
    const small: Check<never> = { probability: 0.1, matches: 10, build: null };
    expect(confirmed([...checks(0.03), ...Array<Check<never>>(19).fill(small)])).toEqual([]);
    expect(confirmed([...checks(0.03), null, null])).toHaveLength(1);
  });

  test("az maça dayanan bulgu üst düzeye çıkamaz", () => {
    const at = (matches: number) =>
      confirmed([{ probability: 0.9999, matches, build: (c: Certainty) => c }])[0];
    expect([2, 3, 4, 5].map(at)).toEqual(["düşük", "orta", "orta", "yüksek"]);
  });

  test("denetim yoksa bulgu yok", () => {
    expect(confirmed([])).toEqual([]);
  });
});
