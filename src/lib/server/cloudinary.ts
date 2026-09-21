import "server-only";
import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { env } from "./env";

let cloudinaryConfigured = false;

function configuredCloudinary() {
  if (!cloudinaryConfigured) {
    cloudinary.config({
      cloud_name: env.cloudinaryCloudName,
      api_key: env.cloudinaryApiKey,
      api_secret: env.cloudinaryApiSecret,
      secure: true,
    });
    cloudinaryConfigured = true;
  }

  return cloudinary;
}

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

interface InspectedImage {
  mime: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
}

function inspectPng(buffer: Buffer): InspectedImage | null {
  if (buffer.length < 24) return null;
  if (!buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return width > 0 && height > 0 ? { mime: "image/png", width, height } : null;
}

function inspectJpeg(buffer: Buffer): InspectedImage | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9) continue;
    if (offset + 2 > buffer.length) break;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) break;
    const sof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (sof && length >= 7) {
      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);
      return width > 0 && height > 0 ? { mime: "image/jpeg", width, height } : null;
    }
    offset += length;
  }
  return null;
}

function inspectWebp(buffer: Buffer): InspectedImage | null {
  if (buffer.length < 30 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WEBP")
    return null;
  const kind = buffer.toString("ascii", 12, 16);
  if (kind === "VP8X" && buffer.length >= 30) {
    const width = 1 + buffer.readUIntLE(24, 3);
    const height = 1 + buffer.readUIntLE(27, 3);
    return { mime: "image/webp", width, height };
  }
  if (kind === "VP8L" && buffer.length >= 25 && buffer[20] === 0x2f) {
    const bits = buffer.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { mime: "image/webp", width, height };
  }
  if (kind === "VP8 " && buffer.length >= 30) {
    const frame = buffer.indexOf(Buffer.from([0x9d, 0x01, 0x2a]), 20);
    if (frame > -1 && frame + 7 < buffer.length) {
      const width = buffer.readUInt16LE(frame + 3) & 0x3fff;
      const height = buffer.readUInt16LE(frame + 5) & 0x3fff;
      return width > 0 && height > 0 ? { mime: "image/webp", width, height } : null;
    }
  }
  return null;
}

export function inspectImage(buffer: Buffer): InspectedImage | null {
  return inspectPng(buffer) ?? inspectJpeg(buffer) ?? inspectWebp(buffer);
}

export function deliveryUrl(publicId: string, width = 1200): string {
  return configuredCloudinary().url(publicId, {
    secure: true,
    resource_type: "image",
    fetch_format: "auto",
    quality: "auto",
    width,
    crop: "limit",
    dpr: "auto",
  });
}

export async function uploadListingImage(buffer: Buffer, ownerId: string): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    const stream = configuredCloudinary().uploader.upload_stream(
      {
        folder: `borrowbox/listings/${ownerId}`,
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
        overwrite: false,
        unique_filename: true,
        use_filename: false,
        transformation: [{ width: 2400, height: 2400, crop: "limit" }],
      },
      (error, result) => {
        if (error || !result) reject(error ?? new Error("Cloudinary upload failed."));
        else resolve(result);
      },
    );
    stream.end(buffer);
  });
}

export async function destroyImage(publicId: string): Promise<void> {
  await configuredCloudinary().uploader.destroy(publicId, { resource_type: "image", invalidate: true });
}

export function ownsAsset(ownerId: string, publicId: string): boolean {
  return publicId.startsWith(`borrowbox/listings/${ownerId}/`);
}
