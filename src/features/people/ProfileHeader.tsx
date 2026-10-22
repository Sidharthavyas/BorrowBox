import { VerificationList } from "@/components/listings/VerificationList";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { StarLine } from "@/components/ui/Rating";
import type { PublicUser } from "@/lib/types";

export function ProfileHeader({ user, headingLevel = 2 }: { user: PublicUser; headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <>
      <div className="profile-head">
        <Avatar id={user.id} name={user.name} image={user.image} size="xl" />
        <div style={{ minWidth: 0 }}>
          <div className="name-row">
            <Heading style={{ fontSize: 18, fontWeight: 700 }}>{user.name}</Heading>
          </div>
          <div className="tiny mt8 inline-icon">
            <Icon name="pin" size={12} /> {user.area}, {user.city}
          </div>
          <div className="tiny" style={{ marginTop: 3 }}>
            Member since {user.memberSince}
          </div>
          {user.newToBorrowBox ? <div className="badge-new mt8">New to BorrowHere</div> : null}
        </div>
      </div>

      <div className="statbar mt16">
        <div>
          <div className="n">{user.completedExchanges}</div>
          <div className="l">Completed</div>
        </div>
        <div>
          <div className="n">{user.completedLends}</div>
          <div className="l">Lends</div>
        </div>
        <div>
          <div className="n">{user.completedBorrows}</div>
          <div className="l">Borrows</div>
        </div>
      </div>

      <div className="trust-role-grid mt16">
        <div className="trust-role-card">
          <div className="small-label">As borrower</div>
          <StarLine
            rating={user.ratingAsBorrower}
            count={user.borrowerReviewCount ? `${user.borrowerReviewCount} reviews` : undefined}
          />
          <div className="tiny mt8">{user.completedBorrows} completed borrows</div>
          {user.reliabilityLabel ? (
            <div className="tiny mt8 inline-icon">
              <Icon name="check" size={13} color="var(--success)" /> {user.reliabilityLabel}
            </div>
          ) : null}
        </div>
        <div className="trust-role-card">
          <div className="small-label">As lender</div>
          <StarLine
            rating={user.ratingAsLender}
            count={user.lenderReviewCount ? `${user.lenderReviewCount} reviews` : undefined}
          />
          <div className="tiny mt8">{user.completedLends} completed lends</div>
        </div>
      </div>
      <div className="mt16">
        <VerificationList verification={user.verification} />
      </div>
    </>
  );
}
