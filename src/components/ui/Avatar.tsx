import { avatarColor, initials } from "@/lib/format";

interface AvatarProps {
  id: string;
  name: string;
  size?: "s" | "m" | "l" | "xl";
}

export function Avatar({ id, name, size = "m" }: AvatarProps) {
  return (
    <span className={`av ${size}`} style={{ background: avatarColor(id || name) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
