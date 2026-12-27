import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "./cn";

/** Genişliği kullanan yer belirler. */
export const inputBase =
  "min-h-11 rounded-lg border border-line-strong bg-surface px-3 text-base text-ink placeholder:text-ink-3 disabled:opacity-50";
const inputClass = cn(inputBase, "w-full");

type FieldProps = { label: string; hint?: ReactNode; className?: string };

function Field({ label, hint, className, children }: FieldProps & { children: (id: string, hintId?: string) => ReactNode }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children(id, hintId)}
      {hint && (
        <p id={hintId} className="mt-1.5 text-sm text-ink-2">
          {hint}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, hint, className, ...input }: FieldProps & Omit<ComponentProps<"input">, "className">) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id, hintId) => <input id={id} aria-describedby={hintId} className={inputClass} {...input} />}
    </Field>
  );
}

export function NumberField(props: ComponentProps<typeof TextField>) {
  return <TextField inputMode="numeric" autoComplete="off" {...props} />;
}

export function SelectField({
  label,
  hint,
  className,
  children,
  ...select
}: FieldProps & Omit<ComponentProps<"select">, "className">) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id, hintId) => (
        <select id={id} aria-describedby={hintId} className={cn(inputClass, "pr-8")} {...select}>
          {children}
        </select>
      )}
    </Field>
  );
}

export function TextArea({ label, hint, className, ...area }: FieldProps & Omit<ComponentProps<"textarea">, "className">) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id, hintId) => (
        <textarea id={id} aria-describedby={hintId} className={cn(inputClass, "min-h-24 py-2.5")} {...area} />
      )}
    </Field>
  );
}
