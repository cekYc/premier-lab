// Otomatik senkron ayarları — data/settings.json içinde, db.json'dan AYRI:
// API anahtarı yedek dışa aktarımına (/api/export) asla dahil olmaz.
import fs from "fs";
import path from "path";

const FILE = path.join(process.cwd(), "data", "settings.json");

export interface Settings {
  henrikApiKey?: string;
  premierTeamName?: string;
  premierTeamTag?: string;
  region?: string; // eu | na | ap | kr | latam | br
}

export function readSettings(): Settings {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf-8")) as Settings;
  } catch {
    return {};
  }
}

export function writeSettings(s: Settings): void {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(s, null, 2), "utf-8");
}

export function isSyncConfigured(s: Settings = readSettings()): boolean {
  return Boolean(s.henrikApiKey && s.premierTeamName && s.premierTeamTag && s.region);
}
