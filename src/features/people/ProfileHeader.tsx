import { VerificationList } from "@/components/listings/VerificationList";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { VerifiedBadge } from "@/components/ui/Rating";
import type { PublicUser } from "@/lib/types";

/** Avatar, stats and verification — shared by the public owner page and your own profile. */
export function ProfileHeader({ user, headingLevel = 2 }: { user: PublicUser; headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const verified = user.verification.phone && user.verification.email;
  return (
    <>
      <div className="profile-head">
        <Avatar id={user.id} name={user.name} size="xl" />
        <div style={{ minWidth: 0 }}>
          <div className="name-row">
            <Heading style={{ fontSize: 18, fontWeight: 700 }}>{user.name}</Heading>
            <VerifiedBadge verified={verified} size={13} />
          </div>
          <div className="tiny mt8 inline-icon">
            <Icon name="pin" size={12} /> {user.area}, {user.city}
          </div>
          <div className="tiny" style={{ marginTop: 3 }}>
            On BorrowBox since {user.memberSince}
          </div>
        </div>
      </div>
      <div className="statbar mt16">
        <div>
          <div className="n">{user.rating ?? "New"}</div>
          <div className="l">Rating</div>
        </div>
        <div>
          <div className="n">{user.exchanges}</div>
          <div className="l">Exchanges</div>
        </div>
        <div>
          <div className="n">{user.lent}</div>
          <div className="l">Lent</div>
        </div>
        <div>
          <div className="n">{user.borrowed}</div>
          <div className="l">Borrowed</div>
        </div>
      </div>
      <div className="mt16">
        <VerificationList verification={user.verification} />
      </div>
    </>
  );
}
