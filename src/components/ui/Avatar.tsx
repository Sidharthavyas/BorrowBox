import { avatarColor, initials } from "@/lib/format";

interface AvatarProps {
  id: string;
  name: string;
  image?: string | null;
  size?: "s" | "m" | "l" | "xl";
}

export function Avatar({ id, name, image, size = "m" }: AvatarProps) {
  return (
    <span className={`av ${size}`} style={{ background: avatarColor(id || name) }} aria-hidden="true">
      {image ? <img src={image} alt="" referrerPolicy="no-referrer" /> : initials(name)}
    </span>
  );
}
