import { NextRequest } from "next/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { hasPassword, isAllowedHost, isLocalHost, isSameOrigin } from "@/lib/server/access";
import { proxy } from "@/proxy";

afterEach(() => vi.unstubAllEnvs());

const basic = (text: string) => `Basic ${Buffer.from(text).toString("base64")}`;

describe("adres denetimi", () => {
  test.each(["localhost:3000", "127.0.0.1", "[::1]:3000", "192.168.1.5:3000"])("%s kabul edilir", (host) => {
    expect(isAllowedHost(host, "")).toBe(true);
  });

  test.each([null, "", "evil.example", "localhost.evil.example", "127.0.0.1.evil.example:3000"])("%s reddedilir", (host) => {
    expect(isAllowedHost(host, "")).toBe(false);
  });

  test("tanımlanan alan adı kabul edilir", () => {
    expect(isAllowedHost("Premier.Ornek.com:443", "baska.com, premier.ornek.com")).toBe(true);
  });

  test("ağ adresi bu bilgisayar sayılmaz", () => {
    expect(isLocalHost("localhost:3000")).toBe(true);
    expect(isLocalHost("192.168.1.5:3000")).toBe(false);
  });
});

describe("kaynak denetimi", () => {
  const from = (headers: Record<string, string>) => isSameOrigin(new Headers({ host: "localhost:3000", ...headers }));

  test("uygulamanın kendi istekleri ve tarayıcı dışı istemciler geçer", () => {
    expect(from({ origin: "http://localhost:3000" })).toBe(true);
    expect(from({ "sec-fetch-site": "same-origin" })).toBe(true);
    expect(from({})).toBe(true);
  });

  test("başka siteden gelen istek geçmez", () => {
    expect(from({ origin: "https://evil.example" })).toBe(false);
    expect(from({ origin: "http://localhost:8080" })).toBe(false);
    expect(from({ origin: "null" })).toBe(false);
    expect(from({ "sec-fetch-site": "cross-site" })).toBe(false);
  });
});

test("parola: kullanıcı adı önemsiz, iki nokta parolaya dahil olabilir", () => {
  expect(hasPassword(basic(":gizli"), "gizli")).toBe(true);
  expect(hasPassword(basic("kaptan:a:b"), "a:b")).toBe(true);
  expect(hasPassword(basic(":şifre"), "şifre")).toBe(true);
  expect(hasPassword(basic(":yanlış"), "gizli")).toBe(false);
  expect(hasPassword(null, "gizli")).toBe(false);
});

describe("proxy", () => {
  const status = (path: string, headers: Record<string, string>) =>
    proxy(new NextRequest(`http://localhost:3000${path}`, { headers })).status;

  test("parola yoksa yalnızca bu bilgisayardan açılır", () => {
    vi.stubEnv("PREMIER_LAB_PASSWORD", "");
    expect(status("/", { host: "localhost:3000" })).toBe(200);
    expect(status("/", { host: "192.168.1.5:3000" })).toBe(403);
  });

  test("parola varsa herkesten istenir", () => {
    vi.stubEnv("PREMIER_LAB_PASSWORD", "gizli");
    expect(status("/", { host: "192.168.1.5:3000" })).toBe(401);
    expect(status("/", { host: "192.168.1.5:3000", authorization: basic(":gizli") })).toBe(200);
  });

  test("başka site API'ye ulaşamaz ama sayfaya bağlantı verebilir", () => {
    const headers = { host: "localhost:3000", "sec-fetch-site": "cross-site" };
    expect(status("/api/data", headers)).toBe(403);
    expect(status("/matches", headers)).toBe(200);
  });
});
