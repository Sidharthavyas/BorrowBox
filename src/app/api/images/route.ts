import { api, created, HttpError, noContent, readJson } from "@/lib/server/http";
import {
  ALLOWED_IMAGE_MIME,
  destroyImage,
  inspectImage,
  MAX_IMAGE_BYTES,
  ownsAsset,
  uploadListingImage,
} from "@/lib/server/cloudinary";
import { collections } from "@/lib/server/models";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requireVerifiedSession } from "@/lib/server/session";
import { z } from "zod";

export const runtime = "nodejs";

const deleteSchema = z.object({ publicId: z.string().trim().min(8).max(220) });

export const POST = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "image-upload", { windowMs: 60 * 60_000, max: 30, userId: session.user.id });
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new HttpError(415, "Upload images as multipart/form-data.", "unsupported_media_type");
  }
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose an image to upload.", "missing_file");
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES)
    throw new HttpError(400, "Images must be 8 MB or smaller.", "file_too_large");
  if (!ALLOWED_IMAGE_MIME.has(file.type))
    throw new HttpError(400, "Use a JPEG, PNG or WebP image.", "invalid_file_type");

  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension || !["jpg", "jpeg", "png", "webp"].includes(extension)) {
    throw new HttpError(400, "The image file extension is not supported.", "invalid_file_extension");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const inspected = inspectImage(buffer);
  if (!inspected || inspected.mime !== file.type) {
    throw new HttpError(400, "The uploaded file does not match a supported image format.", "invalid_image_signature");
  }
  if (inspected.width > 10_000 || inspected.height > 10_000 || inspected.width * inspected.height > 40_000_000) {
    throw new HttpError(400, "The image dimensions are too large.", "invalid_image_dimensions");
  }

  const uploaded = await uploadListingImage(buffer, session.user.id);
  return created({
    image: {
      src: uploaded.secure_url,
      publicId: uploaded.public_id,
      width: uploaded.width,
      height: uploaded.height,
    },
  });
});

export const DELETE = api(async (request) => {
  const session = await requireVerifiedSession(request);
  await enforceRateLimit(request, "image-delete", { windowMs: 60_000, max: 30, userId: session.user.id });
  const { publicId } = deleteSchema.parse(await readJson(request));
  if (!ownsAsset(session.user.id, publicId)) throw new HttpError(403, "You cannot delete this image.", "forbidden");
  const [inUse, inSnapshot, inExchange, inReport, inDispute] = await Promise.all([
    collections.listings.findOne(
      { ownerId: session.user.id, "images.publicId": publicId, status: { $ne: "deleted" } },
      { projection: { id: 1 } },
    ),
    collections.requests.findOne({ "listingSnapshot.image.publicId": publicId }, { projection: { id: 1 } }),
    collections.exchanges.findOne(
      { $or: [{ "pickupEvidence.publicId": publicId }, { "returnEvidence.publicId": publicId }] },
      { projection: { id: 1 } },
    ),
    collections.reports.findOne({ "evidence.publicId": publicId }, { projection: { id: 1 } }),
    collections.disputes.findOne(
      { $or: [{ "evidence.publicId": publicId }, { "responseEvidence.publicId": publicId }] },
      { projection: { id: 1 } },
    ),
  ]);
  if (inUse || inSnapshot || inExchange || inReport || inDispute) {
    throw new HttpError(409, "This image is still referenced by BorrowHere.", "image_in_use");
  }
  await destroyImage(publicId);
  return noContent();
});
