"use client";

import Image from "next/image";
import { useState } from "react";
import { ItemArt } from "@/components/ui/ItemArt";
import type { ArtKey, ListingImage } from "@/lib/types";

interface ListingMediaProps {
  image?: ListingImage;
  art: ArtKey;
  alt: string;
  sizes: string;
  priority?: boolean;
  artStroke?: number;
}

/** A listing photo when there is one, otherwise the item illustration. Falls back gracefully on load errors. */
export function ListingMedia({ image, art, alt, sizes, priority, artStroke }: ListingMediaProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (image && failedSrc !== image.src) {
    return (
      <Image src={image.src} alt={alt} fill sizes={sizes} priority={priority} onError={() => setFailedSrc(image.src)} />
    );
  }
  if (image && failedSrc === image.src) {
    return (
      <span className="img-fallback" role="img" aria-label={`${alt} (photo unavailable)`}>
        <ItemArt art={art} className="art" />
      </span>
    );
  }
  return <ItemArt art={art} strokeWidth={artStroke} />;
}
