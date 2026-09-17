import { ICON_PATHS, ICON_WEIGHTS, type IconName } from "./icon-paths";

export type { IconName };

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  fill?: string;
  strokeWidth?: number;
  className?: string;
  /** Provide a label only when the icon conveys meaning on its own. */
  label?: string;
}

export function Icon({
  name,
  size = 20,
  color = "currentColor",
  fill = "none",
  strokeWidth,
  className,
  label,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={color}
      strokeWidth={strokeWidth ?? ICON_WEIGHTS[name] ?? 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

export function Star({ size = 14 }: { size?: number }) {
  return <Icon name="star" size={size} fill="var(--star)" color="var(--star)" strokeWidth={1} />;
}
