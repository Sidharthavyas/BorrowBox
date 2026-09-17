import type { ReactNode } from "react";

interface FieldProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  note?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Label + control + error wiring. Pass `aria-describedby={errorId(id)}` etc. via `fieldA11y`. */
export function Field({ id, label, hint, error, note, children, className = "field" }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id}>
        {label} {hint ? <span className="hint">{hint}</span> : null}
      </label>
      {children}
      {error ? (
        <p className="errmsg" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
      {note}
    </div>
  );
}

export function fieldA11y(id: string, error?: string, extraDescribedBy?: string) {
  const describedBy = [error ? `${id}-error` : null, extraDescribedBy].filter(Boolean).join(" ");
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
  } as const;
}
