"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { cn } from "@/components/ui/cn";

type Theme = "system" | "light" | "dark";

const OPTIONS = [
  { value: "system", label: "Sistem", icon: Monitor },
  { value: "light", label: "Açık", icon: Sun },
  { value: "dark", label: "Koyu", icon: Moon },
] as const;

/** Çerez, sayfanın bir sonraki açılışta doğru temayla gelmesini sağlar. */
function applyTheme(theme: Theme, cookie: string) {
  document.cookie = `${cookie}=${theme}; path=/; max-age=31536000; samesite=lax`;
  const { dataset } = document.documentElement;
  if (theme === "system") delete dataset.theme;
  else dataset.theme = theme;
}

export function ThemeToggle({ initial, cookie }: { initial: Theme; cookie: string }) {
  const [theme, setTheme] = useState<Theme>(initial);

  function choose(next: Theme) {
    setTheme(next);
    applyTheme(next, cookie);
  }

  return (
    <fieldset className="inline-flex rounded-lg bg-sunken p-1">
      <legend className="sr-only">Tema</legend>
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <label
          key={value}
          className={cn(
            "flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
            theme === value ? "bg-surface font-semibold shadow-sm" : "text-ink-2 hover:text-ink"
          )}
        >
          <input
            type="radio"
            name="theme"
            value={value}
            checked={theme === value}
            onChange={() => choose(value)}
            className="sr-only"
          />
          <Icon aria-hidden className="size-4" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
