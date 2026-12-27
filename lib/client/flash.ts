"use client";

import { useSyncExternalStore } from "react";

// Yönlendirmeden sonra gösterilecek tek mesaj ("14 maç eklendi…").
let message: string | null = null;
const listeners = new Set<() => void>();

export function setFlash(next: string | null): void {
  message = next;
  for (const l of listeners) l();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useFlash = (): string | null =>
  useSyncExternalStore(
    subscribe,
    () => message,
    () => null
  );
