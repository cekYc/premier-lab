// Tek dosyalık JSON veritabanı (data/db.json).
//
// Her değişiklik "oku → değiştir → yaz" adımlarını tek seferde (senkron) yapar;
// Node tek iş parçacıklı olduğundan iki istek birbirinin yazdığını ezemez.
// Veritabanına geçilirse yalnızca bu dosya değişir.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { localDay } from "../domain/time";
import { hasRounds, type Database, type Match, type Team } from "../domain/types";
import { dataFile, readText, writeAtomic } from "./files";
import { DB_VERSION, parseDatabase } from "./schema";

const DB_FILE = () => dataFile("db.json");
const BACKUP_DIR = () => dataFile("backups");
const MAX_BACKUPS = 20;

export const newId = (prefix: string): string => `${prefix}-${randomUUID()}`;

const emptyDb = (): Database => ({ version: DB_VERSION, teams: [], matches: [] });

/** db.json var ama okunamıyor. Üzerine yazmak veriyi yok edeceği için durulur. */
export class CorruptDatabaseError extends Error {
  constructor(detail: string) {
    super(
      `Veri dosyası okunamadı (${DB_FILE()}): ${detail}. Dosyaya dokunulmadı; ` +
        `Ayarlar sayfasından bir yedeği geri yükleyebilirsiniz.`
    );
    this.name = "CorruptDatabaseError";
  }
}

export const readDb = (): Database => load().db;

/** `legacy`: dosya eski sürümden kalma, ilk yazımda biçimi değişecek. */
function load(): { db: Database; legacy: boolean } {
  const text = readText(DB_FILE());
  if (text === null) return { db: emptyDb(), legacy: false };
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, "")); // Not Defteri'nin eklediği imza
  } catch {
    throw new CorruptDatabaseError("geçerli bir JSON değil");
  }
  const parsed = parseDatabase(raw);
  if (!parsed.ok) throw new CorruptDatabaseError(parsed.error);
  return { db: parsed.db, legacy: (raw as { version?: number }).version !== DB_VERSION };
}

const writeDb = (db: Database): void => writeAtomic(DB_FILE(), JSON.stringify(db, null, 2));

/**
 * Veriyi okur, `change` ile değiştirir ve yazar. `change` hata fırlatırsa ya da
 * sonuç geri okunamayacak durumdaysa yazılmaz: tek bozuk kayıt dosyayı kilitleyemez.
 */
export function updateDb<T>(change: (db: Database) => T): T {
  const { db, legacy } = load();
  const result = change(db);
  const check = parseDatabase(db);
  if (!check.ok) throw new Error(`Kayıt geçersiz olduğu için yazılmadı (${check.error}).`);
  if (legacy) backupDb(); // eski sürüme dönülebilsin
  writeDb(db);
  return result;
}

/** Dosyayı olduğu gibi kopyalar; bozuk dosya da yedeklenebilir. */
export function backupDb(): string | null {
  const current = readText(DB_FILE());
  if (current === null) return null;
  fs.mkdirSync(BACKUP_DIR(), { recursive: true });
  // Aynı içeriği yeniden yedeklemek eski, farklı yedekleri listeden düşürür
  const latest = backupFiles().at(-1);
  if (latest && readText(path.join(BACKUP_DIR(), latest)) === current) return latest;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const name = `db-${stamp}.json`;
  fs.copyFileSync(DB_FILE(), path.join(BACKUP_DIR(), name));
  for (const f of backupFiles().slice(0, -MAX_BACKUPS)) fs.rmSync(path.join(BACKUP_DIR(), f), { force: true });
  return name;
}

/** Eskiden yeniye yedek dosyaları. */
const backupFiles = (): string[] =>
  fs
    .readdirSync(BACKUP_DIR())
    .filter((f) => /^db-.*\.json$/.test(f))
    .sort();

/** Tüm veriyi değiştirir; öncekini önce yedekler. */
export function replaceDb(db: Database): string | null {
  const backup = backupDb();
  writeDb({ ...db, version: DB_VERSION });
  return backup;
}

export const clearDb = (): string | null => replaceDb(emptyDb());

// ─── Takımlar ──────────────────────────────────────────────────────────────

export const listOwnTeams = (): Team[] => readDb().teams.filter((t) => t.kind === "own");

export const listOpponents = (): Team[] => readDb().teams.filter((t) => t.kind === "opponent");

export const getTeam = (id: string): Team | null =>
  readDb().teams.find((t) => t.id === id) ?? null;

export function saveTeam(team: Team): void {
  updateDb((db) => {
    const i = db.teams.findIndex((t) => t.id === team.id);
    if (i >= 0) db.teams[i] = team;
    else db.teams.push(team);
  });
}

/** Takımı bütün maçlarıyla birlikte siler. Boş kayıt silinirken yedek gerekmez. */
export function deleteTeam(id: string, { backup = true } = {}): void {
  if (backup) backupDb();
  updateDb((db) => {
    db.teams = db.teams.filter((t) => t.id !== id);
    db.matches = db.matches.filter((m) => m.teamId !== id);
  });
}

// ─── Maçlar ────────────────────────────────────────────────────────────────

/** Yeniden eskiye: önce gün, aynı gün içinde oynanma sırası. */
export const newestFirst = (a: Match, b: Match): number =>
  localDay(b.date).localeCompare(localDay(a.date)) ||
  (b.seq ?? 0) - (a.seq ?? 0) ||
  b.date.localeCompare(a.date);

export const listMatches = (teamId: string): Match[] =>
  readDb()
    .matches.filter((m) => m.teamId === teamId)
    .sort(newestFirst);

export const getMatch = (id: string): Match | null =>
  readDb().matches.find((m) => m.id === id) ?? null;

const sameDay = (db: Database, match: Match): Match[] =>
  db.matches
    .filter(
      (m) =>
        m.id !== match.id && m.teamId === match.teamId && localDay(m.date) === localDay(match.date)
    )
    .sort((a, b) => newestFirst(b, a));

/**
 * Maçı gününün içinde doğru yere koyar ve günün sıra numaralarını yeniler.
 * Saati bilinen (indirilmiş) maç, saati bilinen diğerlerine göre yerleşir;
 * elle girilen maçın saati yoktur, günün sonuna eklenir.
 */
function placeInDay(db: Database, match: Match): void {
  const day = sameDay(db, match);
  const timed = (m: Match) => m.source !== "manual";
  const later = timed(match) ? day.findIndex((m) => timed(m) && m.date > match.date) : -1;
  day.splice(later >= 0 ? later : day.length, 0, match);
  day.forEach((m, i) => (m.seq = i));
}

export type SaveOutcome = "added" | "updated" | "duplicate";

/**
 * Maçı kaydeder. Aynı kaynak maçı AYNI TAKIMDA varsa: çevirici sürümü yeniyse
 * istatistikler yenilenir (notlar ve sıra korunur), değilse dokunulmaz.
 * Aynı maç iki takımda birden bulunabilir: kendi maçınız rakibin de maçıdır.
 */
export function saveMatch(match: Match): SaveOutcome {
  return updateDb((db) => {
    const i = match.sourceMatchId
      ? db.matches.findIndex(
          (m) => m.teamId === match.teamId && m.sourceMatchId === match.sourceMatchId
        )
      : -1;
    if (i < 0) {
      placeInDay(db, match);
      db.matches.push(match);
      return "added";
    }
    const old = db.matches[i];
    if ((old.importVersion ?? 0) >= (match.importVersion ?? 0)) return "duplicate";
    db.matches[i] = {
      ...match,
      id: old.id,
      seq: old.seq,
      notes: old.notes,
      vodUrl: old.vodUrl,
      vodNotes: old.vodNotes,
    };
    return "updated";
  });
}

/** `change` maçı yerinde değiştirir. Gün değişirse maç yeni günün sonuna taşınır. */
export function updateMatch(id: string, change: (m: Match) => void): Match | null {
  return updateDb((db) => {
    const match = db.matches.find((m) => m.id === id);
    if (!match) return null;
    const dayBefore = localDay(match.date);
    change(match);
    if (localDay(match.date) !== dayBefore) placeInDay(db, match);
    return match;
  });
}

/** İndirilmiş bir maç silinirse senkron onu geri getirmesin diye hatırlanır. */
export function deleteMatch(id: string): boolean {
  backupDb();
  return updateDb((db) => {
    const match = db.matches.find((m) => m.id === id);
    if (!match) return false;
    db.matches = db.matches.filter((m) => m !== match);
    const team = db.teams.find((t) => t.id === match.teamId);
    if (team && match.source === "henrikdev" && match.sourceMatchId)
      team.ignoredMatches = [...(team.ignoredMatches ?? []), match.sourceMatchId];
    return true;
  });
}

/** Aynı gün oynanan iki komşu maçın yerini değiştirir. */
export function moveMatch(id: string, direction: "later" | "earlier"): "moved" | "edge" | "missing" {
  return updateDb((db) => {
    const match = db.matches.find((m) => m.id === id);
    if (!match) return "missing";
    const day = [...sameDay(db, match), match].sort((a, b) => newestFirst(b, a));
    day.forEach((m, i) => (m.seq = i));
    const from = day.indexOf(match);
    const other = day[direction === "later" ? from + 1 : from - 1];
    if (!other) return "edge";
    [match.seq, other.seq] = [other.seq, match.seq];
    return "moved";
  });
}

/** Round dökümü olan maç özet formuyla düzenlenemez; döküm asıl kaynaktır. */
export const isEditable = (m: Match): boolean => !hasRounds(m);
