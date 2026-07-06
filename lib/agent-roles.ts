// Ajan → rol haritası. İki yerde kullanılır: dizilim önerisinde ajan havuzu
// uyarısı ve otomatik kadro kurulumunda rol tahmini.
import { Role } from "./types";

export const AGENT_ROLES: Record<string, Role> = {
  jett: "duelist", raze: "duelist", reyna: "duelist", phoenix: "duelist",
  neon: "duelist", yoru: "duelist", iso: "duelist", waylay: "duelist",
  sova: "initiator", fade: "initiator", breach: "initiator", skye: "initiator",
  "kay/o": "initiator", kayo: "initiator", gekko: "initiator", tejo: "initiator",
  omen: "controller", brimstone: "controller", astra: "controller",
  viper: "controller", harbor: "controller", clove: "controller",
  killjoy: "sentinel", cypher: "sentinel", sage: "sentinel",
  chamber: "sentinel", deadlock: "sentinel", vyse: "sentinel",
};

export function guessRoleFromAgent(agent?: string): Role {
  if (!agent) return "flex";
  return AGENT_ROLES[agent.trim().toLowerCase()] ?? "flex";
}
