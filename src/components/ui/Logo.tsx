/**
 * BorrowHere brand mark: a friendly "B" whose lower bowl doubles as a location
 * pin, representing borrowing from people nearby.
 */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={(size * 100) / 140}
      height={size}
      viewBox="0 0 100 140"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="var(--lime)"
        fillRule="evenodd"
        d="M6 20A16 16 0 0 1 22 4h32a28 28 0 0 1 0 56H38v34a12 12 0 0 1-12 12H18A12 12 0 0 1 6 94zM38 22h14a10 10 0 0 1 0 20H38z"
      />
      <path
        fill="var(--ink)"
        stroke="var(--ink)"
        strokeWidth="8"
        strokeLinejoin="round"
        d="M16 132 31.5 78.4A32 32 0 1 1 70.3 118.9z"
      />
      <circle cx="62" cy="88" r="11" fill="var(--lime)" />
    </svg>
  );
}

export function Wordmark({ className = "wordmark" }: { className?: string }) {
  return (
    <span className={className}>
      <LogoMark className="wordmark-mark" />
      <span className="wordmark-text">
        Borrow<span>Here</span>
      </span>
    </span>
  );
}
