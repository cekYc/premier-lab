// Kimler erişebilir? Uygulama kişisel bilgisayarda çalışır ama tarayıcıda açılan
// başka bir site ya da aynı ağdaki biri de ona istek gönderebilir.
import { timingSafeEqual } from "node:crypto";

const LOCAL_NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const IP_ADDRESS = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i;

const hostname = (host: string): string => host.toLowerCase().replace(/:\d+$/, "");

/** İstek bu bilgisayarın kendisine mi yapılmış? */
export const isLocalHost = (host: string | null): boolean => host !== null && LOCAL_NAMES.has(hostname(host));

/**
 * Yalnızca bu bilgisayarın adı, bir IP adresi ya da izin verilen adlar. Yabancı
 * bir alan adı 127.0.0.1'e yönlendirilerek (DNS rebinding) veri okunamaz.
 */
export function isAllowedHost(host: string | null, allowed = process.env.PREMIER_LAB_ALLOWED_HOSTS): boolean {
  if (!host) return false;
  const name = hostname(host);
  const extra = (allowed ?? "").split(",").map((h) => h.trim().toLowerCase());
  return LOCAL_NAMES.has(name) || IP_ADDRESS.test(name) || extra.includes(name);
}

/** Tarayıcıdaki başka bir site bizim adımıza veri değiştiremez ya da indiremez. */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === headers.get("host")?.toLowerCase();
    } catch {
      return false; // "null" gibi kaynağı gizlenmiş istekler
    }
  }
  const site = headers.get("sec-fetch-site");
  return site === null || site === "same-origin" || site === "none";
}

/** Parola tanımlıysa HTTP Basic ile istenir; kullanıcı adı önemsizdir. */
export function hasPassword(authorization: string | null, password: string): boolean {
  const encoded = /^Basic (.+)$/i.exec(authorization ?? "")?.[1];
  if (!encoded) return false;
  const given = Buffer.from(encoded, "base64").toString("utf-8").replace(/^[^:]*:/, "");
  const a = Buffer.from(given);
  const b = Buffer.from(password);
  return a.length === b.length && timingSafeEqual(a, b);
}
