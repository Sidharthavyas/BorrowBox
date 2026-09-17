import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

interface EmptyStateProps {
  title: string;
  body?: string;
  icon?: IconName;
  action?: { label: string; href: string } | { label: string; onClick: () => void };
  secondary?: ReactNode;
  headingLevel?: 1 | 2;
}

export function EmptyState({ title, body, icon = "box", action, secondary, headingLevel = 2 }: EmptyStateProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={24} color="var(--olive)" />
      </div>
      <Heading>{title}</Heading>
      {body ? <p>{body}</p> : null}
      <div className="empty-actions">
        {action &&
          ("href" in action ? (
            <Link className="btn btn-ghost btn-sm" href={action.href}>
              {action.label}
            </Link>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" onClick={action.onClick}>
              {action.label}
            </button>
          ))}
        {secondary}
      </div>
    </div>
  );
}
