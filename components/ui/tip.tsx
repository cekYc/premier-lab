"use client";

import { useId, useRef, type ReactNode } from "react";
import { cn } from "./cn";

const GAP = 8;

/**
 * Kısa açıklama balonu. Fareyle üzerine gelince, klavyeyle odaklanınca ya da
 * dokununca açılır. En üst katmanda durduğu için tablo kenarında kırpılmaz ve
 * ekranın dışına taşmaz.
 */
export function Tip({
  content,
  children,
  className,
  /** İçinde zaten odaklanılabilir bir öğe (bağlantı) varsa false. */
  focusable = true,
}: {
  content: ReactNode;
  children: ReactNode;
  className?: string;
  focusable?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);

  function hide() {
    window.removeEventListener("scroll", hide, true);
    if (bubble.current?.matches(":popover-open")) bubble.current.hidePopover();
  }

  function show() {
    const box = bubble.current;
    if (!box || !trigger.current || box.matches(":popover-open")) return;
    box.showPopover();
    const at = trigger.current.getBoundingClientRect();
    const { width, height } = box.getBoundingClientRect();
    const maxLeft = document.documentElement.clientWidth - width - GAP;
    const left = Math.max(GAP, Math.min(at.left + at.width / 2 - width / 2, maxLeft));
    const above = at.top - height - GAP;
    box.style.left = `${left}px`;
    box.style.top = `${above >= GAP ? above : at.bottom + GAP}px`;
    window.addEventListener("scroll", hide, true);
  }

  return (
    <span
      ref={trigger}
      tabIndex={focusable ? 0 : undefined}
      aria-describedby={focusable ? id : undefined}
      className={cn("inline-flex rounded-sm", className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onClick={show}
      onKeyDown={(e) => e.key === "Escape" && hide()}
    >
      {children}
      <span
        ref={bubble}
        id={id}
        role="tooltip"
        popover="manual"
        className="pointer-events-none fixed inset-auto m-0 w-max max-w-64 rounded-lg bg-ink px-3 py-2 text-left text-sm font-normal whitespace-normal text-bg shadow-lg"
      >
        {content}
      </span>
    </span>
  );
}

/** Kısaltmaların altına noktalı çizgi koyar, açıklamasını gösterir. */
export function Term({ children, help }: { children: ReactNode; help: string }) {
  return (
    <Tip content={help}>
      <span className="cursor-help underline decoration-line-strong decoration-dotted underline-offset-4">
        {children}
      </span>
    </Tip>
  );
}
