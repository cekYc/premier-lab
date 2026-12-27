"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { api, useAction } from "@/lib/client/api";
import { cn } from "@/components/ui/cn";

interface Item {
  id: string;
  name: string;
  detail: string;
}

export function TeamSwitcher({ teams, activeId }: { teams: Item[]; activeId: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const { busy, run, router } = useAction();
  const pathname = usePathname();
  const active = teams.find((t) => t.id === activeId);
  if (!active) return null;

  const close = () => menu.current?.removeAttribute("open");
  const activate = (id: string) =>
    run(async () => {
      close();
      if (id === activeId) return;
      await api("POST", `/api/teams/${id}/activate`);
      // Eski takımın oyuncusu, maçı ya da sezon süzgeci yeni takımda yoktur
      const [, section = ""] = pathname.split("/");
      router.push(`/${section}`);
    });

  return (
    <details
      ref={menu}
      className="group relative"
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && close()}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <summary
        aria-label={`Takım: ${active.name}. Değiştirmek için açın`}
        className="flex min-h-13 items-center gap-2 rounded-lg px-3 py-2 hover:bg-sunken lg:border lg:border-line lg:bg-surface"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold leading-tight">{active.name}</span>
          <span className="block truncate text-sm text-ink-2">{active.detail}</span>
        </span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-ink-2" />
      </summary>
      <div className="absolute top-full left-0 z-30 mt-1 w-full min-w-56 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
        {teams.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={busy}
            onClick={() => activate(t.id)}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-sunken"
          >
            <span className="min-w-0 flex-1 truncate">{t.name}</span>
            <Check aria-hidden className={cn("size-4", t.id !== activeId && "invisible")} />
          </button>
        ))}
        <hr className="my-1.5 border-line" />
        <Link
          href="/team/new"
          onClick={close}
          className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-ink-2 hover:bg-sunken hover:text-ink"
        >
          <Plus aria-hidden className="size-4" />
          Yeni takım
        </Link>
      </div>
    </details>
  );
}
