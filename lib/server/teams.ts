// Takım formunu mevcut kayıtla birleştirir.
import { ROLES, type Player, type Team } from "../domain/types";
import type { TeamInput } from "./input";
import { listOpponents, newId } from "./store";

const norm = (s?: string) => (s ?? "").trim().toLocaleLowerCase("en");

/** Adı ve etiketi aynı olan kayıtlı rakip. */
export const findOpponent = (name: string, tag?: string): Team | undefined =>
  listOpponents().find(
    (t) => norm(t.premierName ?? t.name) === norm(name) && norm(t.premierTag ?? t.tag) === norm(tag)
  );

/**
 * Formda olmayan bilgi (puuid, senkron kayıtları) korunur. Form açıkken senkronun
 * eklediği oyuncular da silinmez; yalnızca kullanıcının sildikleri çıkar.
 */
export function applyTeamInput(existing: Team | null, input: TeamInput): Team {
  const removed = new Set(input.removedPlayerIds);
  const old = new Map((existing?.players ?? []).map((p) => [p.id, p]));
  const edited = (input.players ?? []).map((p): Player => {
    const before = p.id ? old.get(p.id) : undefined;
    return {
      ...before,
      id: before?.id ?? newId("pl"),
      name: p.name,
      tag: p.tag,
      nameEdited: before?.nameEdited || (before?.puuid && before.name !== p.name) || undefined,
      role: ROLES.includes(p.role) ? p.role : "flex",
      // Kullanıcı rolü değiştirdiyse artık tahmin değildir
      roleGuessed: before?.roleGuessed && before.role === p.role ? true : undefined,
      agentPool: [...new Set(p.agentPool)],
    };
  });
  const editedIds = new Set(edited.map((p) => p.id));
  const untouched = [...old.values()].filter((p) => !editedIds.has(p.id) && !removed.has(p.id));

  // Premier adı boşsa maçlar takım adıyla aranır
  const searchedAs = (t: Pick<TeamInput, "name" | "premierName" | "premierTag">) =>
    `${t.premierName ?? t.name}#${t.premierTag ?? ""}`;
  const identityChanged = !existing || searchedAs(existing) !== searchedAs(input);
  return {
    ...existing,
    id: existing?.id ?? newId("team"),
    kind: existing?.kind ?? "own",
    name: input.name,
    tag: input.tag,
    division: input.division,
    premierName: input.premierName,
    premierTag: input.premierTag,
    // Takım kimliği değiştiyse önceki taramanın sonuçları geçersizdir
    scanCache: identityChanged ? undefined : existing?.scanCache,
    failedMatches: identityChanged ? undefined : existing?.failedMatches,
    players: [...edited, ...untouched],
  };
}
