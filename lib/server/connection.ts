import { HenrikClient } from "../henrikdev/client";
import { HttpError } from "./http";
import { readSettings } from "./settings";

/** Kayıtlı anahtarla istemci kurar; anahtar yoksa ne yapılacağını söyler. */
export function connect() {
  const { apiKey, region } = readSettings();
  if (!apiKey)
    throw new HttpError(409, "API anahtarı kayıtlı değil. Ayarlar sayfasından ekleyin.");
  return { client: new HenrikClient(apiKey, region), region };
}
