// Depolamaya dokunan testler için geçici veri klasörü.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach } from "vitest";
import type { Database } from "@/lib/domain/types";

const ENV_KEYS = ["PREMIER_LAB_DATA_DIR", "HENRIKDEV_API_KEY"] as const;

/** Her testten önce boş bir klasör açar, sonra siler. Dosyanın en üstünde çağrılır. */
export function isolateStorage(): void {
  let dir = "";
  let before: (string | undefined)[] = [];

  beforeEach(() => {
    before = ENV_KEYS.map((key) => process.env[key]);
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "premier-lab-test-"));
    process.env.PREMIER_LAB_DATA_DIR = dir;
    delete process.env.HENRIKDEV_API_KEY;
  });

  afterEach(() => {
    ENV_KEYS.forEach((key, i) => {
      if (before[i] === undefined) delete process.env[key];
      else process.env[key] = before[i];
    });
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

/** Testin veri klasöründeki bir dosyanın yolu. */
export const storagePath = (...parts: string[]): string =>
  path.join(process.env.PREMIER_LAB_DATA_DIR!, ...parts);

export const writeRaw = (name: string, content: string): void =>
  fs.writeFileSync(storagePath(name), content, "utf-8");

export const readRaw = (name: string): string => fs.readFileSync(storagePath(name), "utf-8");

export const seedDb = (db: Partial<Database>): void =>
  writeRaw("db.json", JSON.stringify({ version: 2, teams: [], matches: [], ...db }));

/** Yedek dosyalarının adları, eskiden yeniye. */
export const backupNames = (): string[] =>
  fs.existsSync(storagePath("backups")) ? fs.readdirSync(storagePath("backups")).sort() : [];
