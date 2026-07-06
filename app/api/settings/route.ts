import { NextResponse } from "next/server";
import { isSyncConfigured, readSettings, writeSettings } from "@/lib/settings";

// Anahtar asla düz döndürülmez — yalnızca maskelenmiş hali
function mask(key?: string): string | null {
  if (!key) return null;
  return key.length <= 8 ? "••••" : `${key.slice(0, 5)}…${key.slice(-4)}`;
}

export async function GET() {
  const s = readSettings();
  return NextResponse.json({
    configured: isSyncConfigured(s),
    keyMasked: mask(s.henrikApiKey),
    premierTeamName: s.premierTeamName ?? "",
    premierTeamTag: s.premierTeamTag ?? "",
    region: s.region ?? "eu",
  });
}

export async function PUT(req: Request) {
  const b = await req.json();
  const cur = readSettings();
  const next = {
    // boş gönderilen anahtar mevcut anahtarı silmez (maskeli görünüm geri yazılmasın)
    henrikApiKey: b.henrikApiKey?.trim() ? String(b.henrikApiKey).trim() : cur.henrikApiKey,
    premierTeamName: String(b.premierTeamName ?? "").trim() || cur.premierTeamName,
    premierTeamTag: String(b.premierTeamTag ?? "").trim().replace(/^#/, "") || cur.premierTeamTag,
    region: ["eu", "na", "ap", "kr", "latam", "br"].includes(b.region) ? b.region : (cur.region ?? "eu"),
  };
  writeSettings(next);
  return NextResponse.json({ ok: true, configured: isSyncConfigured(next) });
}
