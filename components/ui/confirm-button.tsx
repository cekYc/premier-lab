"use client";

import { useId, useRef, type ComponentProps, type ReactNode } from "react";
import { Button } from "./button";
import { Notice } from "./notice";

/** Geri alınması zor işlemler için: ne olacağını söyler, onay ister. */
export function ConfirmButton({
  title,
  body,
  confirmLabel,
  onConfirm,
  busy = false,
  error,
  children,
  ...button
}: {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  /** Başarılıysa true döner ve pencere kapanır; hata pencerede gösterilir. */
  onConfirm: () => Promise<boolean>;
  busy?: boolean;
  error?: string | null;
} & Omit<ComponentProps<typeof Button>, "onClick" | "title">) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <Button {...button} onClick={() => dialog.current?.showModal()}>
        {children}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-6 text-left text-ink whitespace-normal"
      >
        <h2 id={titleId} className="text-xl">
          {title}
        </h2>
        <div className="mt-2 text-ink-2">{body}</div>
        {error && (
          <Notice kind="error" className="mt-4">
            {error}
          </Notice>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button onClick={() => dialog.current?.close()}>Vazgeç</Button>
          <Button variant="danger" disabled={busy} onClick={async () => {
              if (await onConfirm()) dialog.current?.close();
            }}>
            {confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
