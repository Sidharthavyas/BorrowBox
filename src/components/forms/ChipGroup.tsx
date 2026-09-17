"use client";

interface ChipGroupProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  tone?: "ink" | "lime";
  wrap?: boolean;
  hideLabel?: boolean;
  className?: string;
}

/** Single-select chips exposed as a radio group. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  tone = "ink",
  wrap,
  hideLabel,
  className = "",
}: ChipGroupProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={hideLabel ? label : undefined}
      className={`chiprow${wrap ? " wraps" : ""} ${className}`.trim()}
      onKeyDown={(e) => {
        if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
        e.preventDefault();
        const i = options.findIndex((o) => o.value === value);
        const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
        const next = options[(i + step + options.length) % options.length];
        onChange(next.value);
        const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>("button");
        buttons[(i + step + options.length) % options.length]?.focus();
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            className={`chip${tone === "lime" ? " lime" : ""}${on ? " on" : ""}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
