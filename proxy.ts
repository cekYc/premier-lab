import { NextResponse, type NextRequest } from "next/server";
import { hasPassword, isAllowedHost, isLocalHost, isSameOrigin } from "@/lib/server/access";

const refuse = (status: number, error: string, headers?: HeadersInit) =>
  NextResponse.json({ ok: false, error }, { status, headers });

/** Her istekten önce çalışan erişim denetimi; kuralların nedeni access.ts'te. */
export function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  if (!isAllowedHost(host))
    return refuse(403, "Bu adresten erişime izin verilmiyor. IP adresini kullanın ya da adı PREMIER_LAB_ALLOWED_HOSTS ayarına ekleyin.");

  const password = process.env.PREMIER_LAB_PASSWORD;
  if (!password && !isLocalHost(host))
    return refuse(403, "Ağdan erişim için PREMIER_LAB_PASSWORD tanımlanmalı. Bkz. README.");
  if (password && !hasPassword(request.headers.get("authorization"), password))
    return refuse(401, "Parola gerekli.", {
      "WWW-Authenticate": 'Basic realm="Premier Lab", charset="UTF-8"',
    });

  if (request.nextUrl.pathname.startsWith("/api/") && !isSameOrigin(request.headers))
    return refuse(403, "İstek başka bir siteden geldiği için reddedildi.");

  return NextResponse.next();
}

export const config = {
  matcher: "/((?!_next/static|_next/image|icon.svg).*)",
};
