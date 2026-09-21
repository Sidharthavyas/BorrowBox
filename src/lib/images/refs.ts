import type { ListingImage } from "@/lib/types";

/** Return only persisted image references that are safe to submit to an API. */
export function uploadedImageRefs(images: ListingImage[]) {
  return images.flatMap((image) =>
    image.publicId ? [{ publicId: image.publicId, width: image.width, height: image.height }] : [],
  );
}
