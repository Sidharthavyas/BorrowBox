import { Icon, Star } from "./Icon";

export function StarLine({ rating, count, size = 13 }: { rating: number | null; count?: string; size?: number }) {
  if (rating == null) {
    return (
      <span className="badge-new" style={{ fontSize: size }}>
        New member
      </span>
    );
  }
  return (
    <span className="stars" style={{ fontSize: size }}>
      <Star size={size + 1} />
      <b>{rating}</b>
      {count ? <span className="muted">({count})</span> : null}
    </span>
  );
}

export function StarRow({ rating, size = 15 }: { rating: number; size?: number }) {
  return (
    <span className="stars-row" role="img" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Icon
          key={i}
          name="star"
          size={size}
          strokeWidth={1}
          color="var(--star)"
          fill={i < Math.round(rating) ? "var(--star)" : "none"}
        />
      ))}
    </span>
  );
}

export function VerifiedBadge({ verified, size = 12 }: { verified: boolean; size?: number }) {
  if (!verified) return <span className="badge-new">Not verified yet</span>;
  return (
    <span className="badge-verif">
      <Icon name="check" size={size} color="var(--success)" /> Verified
    </span>
  );
}
