"use client";

export function SwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="switch-row">
      <div className="meta">
        <div className="strong" style={{ fontSize: 14.5 }} id={`sw-${label}`}>
          {label}
        </div>
        {description ? <div className="tiny mt8">{description}</div> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`sw-${label}`}
        className="switch"
        onClick={() => onChange(!checked)}
      />
    </div>
  );
}
