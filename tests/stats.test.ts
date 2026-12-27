import { describe, expect, test } from "vitest";
import {
  evidence,
  mean,
  normalCdf,
  probAbove,
  probBelow,
  probGap,
  rate,
  RateSum,
  scale,
  shrink,
} from "@/lib/analysis/stats";

/** Bağımsız doğrulama: P(X > x), X ~ Binom(n, p), terim terim. */
function binomialTail(x: number, n: number, p: number): number {
  let total = 0;
  for (let k = x + 1; k <= n; k++) {
    let choose = 1;
    for (let i = 1; i <= k; i++) choose = (choose * (n - k + i)) / i;
    total += choose * p ** k * (1 - p) ** (n - k);
  }
  return total;
}

describe("probBelow", () => {
  test("5/20, %50'nin altında: 1 - 27896 / 2^21", () => {
    // C(21,0)+...+C(21,5) = 1+21+210+1330+5985+20349 = 27896
    expect(probBelow(5, 20, 0.5)).toBeCloseTo(1 - 27896 / 2 ** 21, 12);
  });

  test("0/1, %50'nin altında: 3/4", () => {
    // Düz önselle sonsal Beta(1,2): P(p < 0,5) = 1 - 0,5^2
    expect(probBelow(0, 1, 0.5)).toBeCloseTo(0.75, 12);
  });

  test.each([
    [7, 16, 0.5],
    [3, 12, 0.8],
    [2, 15, 0.28],
    [30, 40, 0.69],
    [0, 12, 0.2],
    [12, 12, 0.79],
  ])("%i/%i, hedef %f: binom kuyruğuyla aynı", (num, den, target) => {
    expect(probBelow(num, den, target)).toBeCloseTo(binomialTail(num, den + 1, target), 10);
  });

  test("veri yoksa 0,5", () => {
    expect(probBelow(0, 0, 0.3)).toBe(0.5);
    expect(probAbove(0, 0, 0.3)).toBe(0.5);
  });

  test("hedef 0 ve 1 uçları", () => {
    expect(probBelow(3, 10, 0)).toBe(0);
    expect(probBelow(3, 10, 1)).toBe(1);
  });

  test("500 denemede kesin değerler", () => {
    expect(probBelow(0, 500, 0.01)).toBeCloseTo(1 - 0.99 ** 501, 10);
    expect(probBelow(500, 500, 0.99)).toBeCloseTo(0.99 ** 501, 10);
    expect(probBelow(250, 500, 0.5)).toBeCloseTo(0.5, 10); // tam simetri
  });

  test("500 denemede uç oranlar taşmaz", () => {
    expect(probBelow(0, 500, 0.8)).toBeCloseTo(1, 10);
    expect(probBelow(500, 500, 0.2)).toBeCloseTo(0, 10);
  });

  test("kazanma ile kaybetme simetriktir", () => {
    expect(probBelow(6, 25, 0.4)).toBeCloseTo(probAbove(19, 25, 0.6), 10);
  });
});

describe("normalCdf", () => {
  test.each([
    [0, 0.5],
    [1, 0.8413447],
    [1.96, 0.9750021],
    [-1.2816, 0.0999915],
    [-3, 0.0013499],
  ])("z = %f", (z, expected) => {
    expect(normalCdf(z)).toBeCloseTo(expected, 6);
  });

  test("uçlarda 0 ve 1'e gider", () => {
    expect(normalCdf(40)).toBe(1);
    expect(normalCdf(-40)).toBe(0);
  });
});

describe("probGap", () => {
  test("15/20 ile 5/20 arasındaki fark", () => {
    // Birer kazanç ve kayıp eklenir: 16/22 ve 6/22, z = 0,4545 / 0,13428 = 3,385
    expect(probGap(rate(15, 20, 1), rate(5, 20, 1))).toBeCloseTo(0.99964, 4);
  });

  test("aynı oranlarda 0,5; veri yoksa 0,5", () => {
    expect(probGap(rate(10, 20, 1), rate(10, 20, 1))).toBeCloseTo(0.5, 6);
    expect(probGap(rate(10, 20, 1), rate(0, 0, 0))).toBe(0.5);
  });

  test("istenen fark büyüdükçe olasılık düşer", () => {
    const high = rate(15, 20, 1);
    const low = rate(5, 20, 1);
    // Düzeltilmiş fark tam 10/22: bu kadarını istemek yazı tura olur
    expect(probGap(high, low, 10 / 22)).toBeCloseTo(0.5, 6);
  });
});

describe("oran ve ortalama yardımcıları", () => {
  test("payda 0 ise oran null, 0 değil", () => {
    expect(rate(0, 0, 0).value).toBeNull();
    expect(rate(0, 5, 1).value).toBe(0);
  });

  test("RateSum verisi olmayan maçı atlar, fırsat çıkmayan maçı sayar", () => {
    const sum = new RateSum();
    sum.add({ won: 3, played: 10 });
    sum.add(undefined);
    sum.add({ won: 0, played: 0 });
    sum.add({ won: 2, played: 5 });
    expect(sum.rate).toEqual({ value: 5 / 15, num: 5, den: 15, matches: 3 });
  });

  test("kanıt gücü: çok roundlu oran küçültülür, pistol küçültülmez", () => {
    expect(evidence(rate(30, 60, 3))).toMatchObject({ num: 20, den: 40, matches: 3 });
    expect(evidence(rate(5, 20, 10))).toMatchObject({ num: 5, den: 20 });
  });

  test("shrink az veriyi önsele çeker", () => {
    expect(shrink(1, 1, 0.5, 10)).toBeCloseTo(6 / 11, 12);
    expect(shrink(0, 0, 0.3, 10)).toBeCloseTo(0.3, 12);
    expect(shrink(800, 1000, 0.5, 10)).toBeCloseTo(805 / 1010, 12);
  });

  test("scale 0-100 arasında kalır", () => {
    expect(scale(15, 10, 20)).toBe(50);
    expect(scale(5, 10, 20)).toBe(0);
    expect(scale(25, 10, 20)).toBe(100);
  });

  test("boş listenin ortalaması yoktur", () => {
    expect(mean([])).toBeNull();
    expect(mean([1, 2, 6])).toBe(3);
  });
});
