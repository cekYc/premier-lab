// HenrikDev bağlantısı ve harita havuzu. Takım verisinden ayrı dosyada durur; API
// anahtarı bu yüzden yedek dosyasına hiçbir zaman girmez.
import { z } from "zod";
import { DEFAULT_MAP_POOL, REGIONS, type Region } from "../domain/game";
import { dataFile, readText, writeAtomic } from "./files";

const file = () => dataFile("settings.json");

const schema = z.object({
  henrikApiKey: z.string().min(1).optional().catch(undefined),
  region: z.enum(REGIONS).optional().catch(undefined),
  mapPool: z.array(z.string()).min(1).optional().catch(undefined),
});

type Saved = z.infer<typeof schema>;

export interface Settings {
  apiKey?: string;
  /** Anahtar .env dosyasından geliyorsa arayüzden silinemez. */
  apiKeyFromEnv: boolean;
  region: Region;
  mapPool: readonly string[];
}

function readSaved(): Saved {
  try {
    const parsed = schema.safeParse(JSON.parse(readText(file()) ?? "{}"));
    return parsed.success ? parsed.data : {};
  } catch {
    // Bozuk ayar dosyası veri kaybı değildir: ayarlar yeniden girilebilir.
    return {};
  }
}

export function readSettings(): Settings {
  const saved = readSaved();
  const fromEnv = process.env.HENRIKDEV_API_KEY?.trim();
  return {
    apiKey: saved.henrikApiKey ?? (fromEnv || undefined),
    apiKeyFromEnv: !saved.henrikApiKey && Boolean(fromEnv),
    region: saved.region ?? "eu",
    mapPool: saved.mapPool ?? DEFAULT_MAP_POOL,
  };
}

export function updateSettings(change: {
  apiKey?: string | null;
  region?: Region;
  mapPool?: string[];
}): void {
  const next: Saved = { ...readSaved() };
  if (change.apiKey === null) delete next.henrikApiKey;
  else if (change.apiKey) next.henrikApiKey = change.apiKey;
  if (change.region) next.region = change.region;
  if (change.mapPool) next.mapPool = change.mapPool;
  writeAtomic(file(), JSON.stringify(next, null, 2));
}

/** Arayüze anahtarın yalnızca son dört karakteri gider. */
export const maskKey = (key?: string): string | null => (key ? `••••${key.slice(-4)}` : null);
