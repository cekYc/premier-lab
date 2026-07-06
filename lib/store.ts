// Basit JSON dosya deposu. Repository arayüzü sabit — ileride PostgreSQL'e
// geçerken yalnızca bu dosya değişir, analiz ve UI katmanı aynen kalır.
import fs from "fs";
import path from "path";
import { DB, Match, Team } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

const EMPTY: DB = { teams: [], matches: [] };

export function readDB(): DB {
  try {
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    const db = JSON.parse(raw) as DB;
    return { teams: db.teams ?? [], matches: db.matches ?? [] };
  } catch {
    return { ...EMPTY };
  }
}

export function writeDB(db: DB): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf-8");
  fs.renameSync(tmp, DB_FILE);
}

// Yıkıcı işlemler (temizle, demo yükle, geri yükle) öncesi otomatik yedek.
// data/backups/ altında tutulur; son 20 yedek saklanır.
export function backupDB(): string | null {
  const db = readDB();
  if (db.teams.length === 0 && db.matches.length === 0) return null; // boşsa yedeğe gerek yok
  const dir = path.join(DATA_DIR, "backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const file = path.join(dir, `db-${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify(db, null, 2), "utf-8");
  const old = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("db-") && f.endsWith(".json"))
    .sort()
    .slice(0, -20);
  for (const f of old) fs.unlinkSync(path.join(dir, f));
  return file;
}

// Kendi takımlarınız: "opponent" olmayanlar. Rakipler scouting içindir.
export function listOwnTeams(): Team[] {
  return readDB().teams.filter((t) => t.kind !== "opponent");
}

// Aktif takım: tercih (cookie'den gelen id) varsa o, yoksa ilk kendi takım.
export function getActiveTeam(preferredId?: string): Team | null {
  const own = listOwnTeams();
  return own.find((t) => t.id === preferredId) ?? own[0] ?? null;
}

export function getTeam(id: string): Team | null {
  return readDB().teams.find((t) => t.id === id) ?? null;
}

export function listOpponents(): Team[] {
  return readDB().teams.filter((t) => t.kind === "opponent");
}

export function upsertTeam(team: Team): void {
  const db = readDB();
  const i = db.teams.findIndex((t) => t.id === team.id);
  if (i >= 0) db.teams[i] = team;
  else db.teams.push(team);
  writeDB(db);
}

export function deleteTeam(id: string): void {
  const db = readDB();
  db.teams = db.teams.filter((t) => t.id !== id);
  db.matches = db.matches.filter((m) => m.teamId !== id); // maçları da temizle
  writeDB(db);
}

const dayOf = (m: Match) => m.date.slice(0, 10);

// Görüntü sırası: gün (yeni → eski), gün içinde seq (büyük = daha geç oynandı),
// eşitlikte tam tarih. Form eğrisi/momentum bu sıraya dayanır — sıra veridir.
export function matchOrderDesc(a: Match, b: Match): number {
  return (
    dayOf(b).localeCompare(dayOf(a)) ||
    (b.seq ?? 0) - (a.seq ?? 0) ||
    b.date.localeCompare(a.date)
  );
}

export function listMatches(teamId: string): Match[] {
  return readDB()
    .matches.filter((m) => m.teamId === teamId)
    .sort(matchOrderDesc);
}

export function addMatch(match: Match): { ok: boolean; reason?: string } {
  const db = readDB();
  if (
    match.sourceMatchId &&
    db.matches.some((m) => m.sourceMatchId === match.sourceMatchId)
  ) {
    return { ok: false, reason: "Bu maç zaten kayıtlı (aynı kaynak maç id'si)." };
  }
  // Aynı günün en üstüne gelsin: gün içi en büyük seq + 1
  const sameDay = db.matches.filter(
    (m) => m.teamId === match.teamId && dayOf(m) === dayOf(match)
  );
  match.seq = sameDay.length > 0 ? Math.max(...sameDay.map((m) => m.seq ?? 0)) + 1 : 0;
  db.matches.push(match);
  writeDB(db);
  return { ok: true };
}

// Aynı güne ait komşu maçla yer değiştirir. Farklı günlere taşıma bilinçli
// olarak yok: günler arası sıra tarihle belirlenir — maçın tarihini düzenleyin.
export function moveMatch(id: string, dir: "up" | "down"): { ok: boolean; reason?: string } {
  const db = readDB();
  const target = db.matches.find((m) => m.id === id);
  if (!target) return { ok: false, reason: "Maç bulunamadı." };

  const group = db.matches
    .filter((m) => m.teamId === target.teamId && dayOf(m) === dayOf(target))
    .sort(matchOrderDesc);
  const idx = group.findIndex((m) => m.id === id);
  const j = dir === "up" ? idx - 1 : idx + 1;
  if (j < 0 || j >= group.length)
    return {
      ok: false,
      reason: "Bu yönde aynı güne ait maç yok — günler arası sıra tarihle belirlenir, maçın tarihini düzenleyin.",
    };

  // Gün grubunu mevcut görüntü sırasına göre normalize et, sonra ikisini değiştir
  group.forEach((m, i) => {
    m.seq = group.length - 1 - i;
  });
  const tmp = group[idx].seq;
  group[idx].seq = group[j].seq;
  group[j].seq = tmp;
  writeDB(db);
  return { ok: true };
}

export function deleteMatch(id: string): void {
  const db = readDB();
  db.matches = db.matches.filter((m) => m.id !== id);
  writeDB(db);
}

export function getMatch(id: string): Match | null {
  return readDB().matches.find((m) => m.id === id) ?? null;
}

export function updateMatch(id: string, mutate: (m: Match) => void): boolean {
  const db = readDB();
  const m = db.matches.find((x) => x.id === id);
  if (!m) return false;
  mutate(m);
  writeDB(db);
  return true;
}

export function resetDB(db: DB): void {
  writeDB(db);
}
