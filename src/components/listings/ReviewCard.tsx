import { Avatar } from "@/components/ui/Avatar";
import { StarLine } from "@/components/ui/Rating";
import type { Review } from "@/lib/types";

export function ReviewCard({ review }: { review: Review }) {
  return (
    <article className="review">
      <div className="review-head">
        <div className="review-author">
          <Avatar id={review.authorName} name={review.authorName} size="m" />
          <div>
            <div className="strong" style={{ fontSize: 14 }}>
              {review.authorName}
            </div>
            <div className="tiny">
              {review.role} · {review.when}
            </div>
          </div>
        </div>
        <span aria-label={`${review.rating} out of 5`}>
          <StarLine rating={review.rating} />
        </span>
      </div>
      <p className="sub mt12" style={{ fontSize: 14 }}>
        {review.text}
      </p>
    </article>
  );
}
