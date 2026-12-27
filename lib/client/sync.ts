"use client";

import type { SyncReport } from "@/lib/server/sync";
import { api } from "./api";

const MAX_ROUNDS = 20;
const MAX_WAITS = 3;
/** Daha uzun bekleme gerekiyorsa kullanıcıya bırakılır. */
const MAX_WAIT_SECONDS = 70;

const sleep = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));

/**
 * Senkronu bütün maçlar inene kadar sürdürür. Sunucu her çağrıda birkaç maç
 * indirir; dakikalık istek sınırı dolarsa süre beklenip devam edilir.
 */
export async function syncUntilDone(
  call: () => Promise<{ report: SyncReport }>,
  onProgress: (message: string) => void
): Promise<SyncReport> {
  let { report: total } = await call();
  // İlk maçlar indikten sonraki hata, inenleri boşa çıkarmaz: rapora yazılır
  const next = async (): Promise<SyncReport> => {
    try {
      return (await call()).report;
    } catch (e) {
      const interrupted = e instanceof Error ? e.message : "Bağlantı koptu.";
      return { ...total, added: 0, updated: 0, failed: [], playersAdded: [], otherTeams: [], interrupted, retryAfter: undefined };
    }
  };
  let waits = 0;
  for (let i = 1; i < MAX_ROUNDS && (total.remaining > 0 || total.interrupted); i++) {
    const done = total.added + total.updated;
    if (total.interrupted) {
      const { retryAfter } = total;
      if (!retryAfter || retryAfter > MAX_WAIT_SECONDS || waits >= MAX_WAITS) break;
      waits += 1;
      for (let left = retryAfter + 1; left > 0; left--) {
        onProgress(`${done} maç alındı. İstek sınırı için ${left} sn bekleniyor`);
        await sleep(1);
      }
    }
    onProgress(`${done} maç alındı, devam ediyor…`);
    const report = await next();
    const progressed = report.added + report.updated + report.otherTeams.length + report.failed.length > 0;
    total = {
      ...report,
      added: total.added + report.added,
      updated: total.updated + report.updated,
      failed: [...total.failed.filter((f) => !report.failed.some((r) => r.id === f.id)), ...report.failed],
      playersAdded: [...total.playersAdded, ...report.playersAdded],
      otherTeams: [...total.otherTeams, ...report.otherTeams],
    };
    if (!progressed && !report.interrupted) break;
  }
  return total;
}

export const syncTeamRequest = (teamId: string) => () =>
  api<{ report: SyncReport }>("POST", `/api/teams/${teamId}/sync`);

export const syncPlayerRequest = (teamId: string, riotId: string) => () =>
  api<{ report: SyncReport }>("POST", `/api/teams/${teamId}/sync-player`, { riotId });

/** Raporu kullanıcıya söylenecek cümlelere çevirir. */
export function describeSync(r: SyncReport): string {
  const parts: string[] = [];
  if (r.added > 0) parts.push(`${r.added} yeni maç eklendi.`);
  if (r.updated > 0) parts.push(`${r.updated} eski maç yeniden hesaplandı.`);
  if (r.playersAdded.length > 0)
    parts.push(`Kadroya eklendi: ${[...new Set(r.playersAdded)].join(", ")}. Rollerini Takım sayfasından kontrol edin.`);
  if (r.interrupted)
    parts.push(`${r.remaining > 0 ? `${r.remaining} maç kaldı. ` : "Tarama yarım kaldı. "}${r.interrupted}`);
  else if (r.remaining > 0) parts.push(`${r.remaining} maç kaldı. Devam etmek için yeniden basın.`);
  if (r.failed.length > 0) parts.push(`${r.failed.length} maç alınamadı: ${r.failed[0].reason}`);
  if (r.added + r.updated === 0 && r.otherTeams.length > 0) {
    const names = [...new Set(r.otherTeams.map((t) => t.name))].slice(0, 5);
    parts.push(`Bu takım adıyla yeni maç yok. Oyuncunun diğer takımları: ${names.join(", ")}.`);
  }
  return parts.length > 0 ? parts.join(" ") : "Yeni maç yok, her şey güncel.";
}
