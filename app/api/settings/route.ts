import { readBody, route } from "@/lib/server/http";
import { settingsInput } from "@/lib/server/input";
import { updateSettings } from "@/lib/server/settings";

export const PUT = route(async (req) => {
  updateSettings(await readBody(req, settingsInput));
  return {};
});
