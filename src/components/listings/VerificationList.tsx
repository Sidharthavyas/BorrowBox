import { Icon } from "@/components/ui/Icon";
import type { Verification } from "@/lib/types";

const ITEMS: { key: keyof Verification; on: string; off: string }[] = [
  { key: "phone", on: "Phone verified", off: "Phone not verified yet" },
  { key: "email", on: "Email verified", off: "Email not verified yet" },
  { key: "studentId", on: "Student ID verified", off: "Student ID not added" },
];

export function VerificationList({ verification }: { verification: Verification }) {
  return (
    <div className="trust">
      <ul>
        {ITEMS.map((item) => (
          <li key={item.key} className={verification[item.key] ? undefined : "off"}>
            {verification[item.key] ? (
              <Icon name="check" size={16} color="var(--success)" />
            ) : (
              <Icon name="clock" size={16} color="var(--olive)" />
            )}
            {verification[item.key] ? item.on : item.off}
          </li>
        ))}
      </ul>
    </div>
  );
}
