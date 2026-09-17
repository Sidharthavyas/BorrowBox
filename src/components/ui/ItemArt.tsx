import { ART_PATHS, type ArtKey } from "./art-paths";

interface ItemArtProps {
  art: ArtKey | string;
  strokeWidth?: number;
  className?: string;
}

/** Offline-safe inline illustration used when a listing has no photo. */
export function ItemArt({ art, strokeWidth = 3.2, className = "art" }: ItemArtProps) {
  const paths = ART_PATHS[art as ArtKey] ?? ART_PATHS.box;
  return (
    <svg
      className={className}
      viewBox="0 0 200 160"
      fill="none"
      stroke="var(--ink)"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths}
    </svg>
  );
}
