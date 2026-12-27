"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { isActive, MAIN_LINKS, SIDE_LINKS, type NavLink } from "./nav-links";

export function SidebarNav() {
  const pathname = usePathname();
  const item = ({ href, label, icon: Icon }: NavLink) => {
    const active = isActive(pathname, href);
    return (
      <li key={href}>
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem]",
            active ? "bg-ink font-semibold text-bg" : "text-ink-2 hover:bg-sunken hover:text-ink"
          )}
        >
          <Icon aria-hidden className="size-[1.125rem] shrink-0" />
          {label}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Ana menü" className="flex flex-1 flex-col justify-between gap-6">
      <ul className="space-y-1">{MAIN_LINKS.map(item)}</ul>
      <ul className="space-y-1">{SIDE_LINKS.map(item)}</ul>
    </nav>
  );
}

/** Telefonda alt çubuk: beş ana sayfa başparmağın altında. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Ana menü"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {MAIN_LINKS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-15 flex-col items-center justify-center gap-1 text-xs",
                  active ? "font-semibold text-ink" : "text-ink-2"
                )}
              >
                <span className={cn("rounded-full px-3 py-0.5", active && "bg-ink text-bg")}>
                  <Icon aria-hidden className="size-5" />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function TopBarLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex">
      {SIDE_LINKS.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            href={href}
            aria-label={label}
            aria-current={isActive(pathname, href) ? "page" : undefined}
            className={cn(
              "flex size-11 items-center justify-center rounded-lg",
              isActive(pathname, href) ? "bg-sunken text-ink" : "text-ink-2"
            )}
          >
            <Icon aria-hidden className="size-5" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
