import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

const LOOK = {
  error: { icon: CircleAlert, className: "bg-bad-soft text-bad" },
  success: { icon: CircleCheck, className: "bg-good-soft text-good" },
  info: { icon: Info, className: "bg-sunken text-ink-2" },
};

export function Notice({ kind, children, className }: { kind: keyof typeof LOOK; children: ReactNode; className?: string }) {
  const { icon: Icon, className: look } = LOOK[kind];
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2.5 rounded-lg px-4 py-3 text-[0.9375rem]", look, className)}
    >
      <Icon aria-hidden className="mt-0.5 size-[1.125rem] shrink-0" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}
