import { Icon } from "@/components/ui/Icon";
import type { Verification } from "@/lib/types";

export function VerificationList({ verification }: { verification: Verification }) {
  if (!verification.email) return null;
  return (
    <div className="trust">
      <ul>
        <li>
          <Icon name="check" size={16} color="var(--success)" /> Email verified
        </li>
      </ul>
    </div>
  );
}
