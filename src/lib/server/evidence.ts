import "server-only";
import type { ListingImage } from "@/lib/types";
import { deliveryUrl, ownsAsset } from "./cloudinary";
import { HttpError } from "./http";

interface ImageRef {
  publicId: string;
  width: number;
  height: number;
}

export function evidenceImages(userId: string, refs: ImageRef[] = []): ListingImage[] {
  if (refs.some((image) => !ownsAsset(userId, image.publicId))) {
    throw new HttpError(403, "One or more evidence images do not belong to your account.", "invalid_image_owner");
  }
  return refs.map((image) => ({
    publicId: image.publicId,
    width: image.width,
    height: image.height,
    src: deliveryUrl(image.publicId),
  }));
}
