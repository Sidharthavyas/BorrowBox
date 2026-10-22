import { apiRequest } from "@/lib/api/client";
import type { ListingImage } from "@/lib/types";
import { ImageUploadError } from "./errors";

/**
 * All listing-photo bytes go through BorrowHere first. The server validates the
 * real file signature/dimensions, enforces ownership/rate limits, then uploads
 * to Cloudinary. No Cloudinary secret or unsigned upload preset reaches the browser.
 */
export interface ImageUploader {
  upload(file: File): Promise<ListingImage>;
  remove(image: ListingImage): Promise<void>;
}

export { ImageUploadError, MAX_SOURCE_BYTES } from "./errors";

export const imageUploader: ImageUploader = {
  async upload(file) {
    const form = new FormData();
    form.append("file", file, file.name);
    try {
      const data = await apiRequest<{ image: ListingImage }>("/api/images", { method: "POST", body: form });
      return data.image;
    } catch (error) {
      throw new ImageUploadError(error instanceof Error ? error.message : "The photo could not be uploaded.");
    }
  },
  async remove(image) {
    if (!image.publicId) return;
    await apiRequest("/api/images", { method: "DELETE", body: JSON.stringify({ publicId: image.publicId }) });
  },
};
