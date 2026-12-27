// data/ klasörü ve güvenli dosya yazımı.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** Varsayılan: proje klasöründeki data/. Testler ve kurulumlar değiştirebilir. */
export const dataDir = (): string =>
  process.env.PREMIER_LAB_DATA_DIR || path.join(process.cwd(), "data");

export const dataFile = (...parts: string[]): string =>
  // Derleyici veri klasörünü izlemesin; kullanıcı verisi çıktıya karışmamalı
  path.join(/* turbopackIgnore: true */ dataDir(), ...parts);

/** Dosya yoksa null; okunamıyorsa hata fırlatır (sessizce "boş" sayılmaz). */
export function readText(file: string): string | null {
  try {
    return fs.readFileSync(file, "utf-8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Önce geçici dosyaya yazar, sonra yerine taşır: yarım kalan yazım veriyi bozmaz. */
export function writeAtomic(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmp, text, { encoding: "utf-8", mode: 0o600 });
    renameWithRetry(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

// Windows'ta virüs tarayıcısı dosyayı kısa süre kilitleyebilir.
function renameWithRetry(from: string, to: string): void {
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (attempt >= 4 || (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES")) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * (attempt + 1));
    }
  }
}
