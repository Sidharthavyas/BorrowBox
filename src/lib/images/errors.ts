export class ImageUploadError extends Error {}

/** Largest original photo accepted by the production upload endpoint. */
export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
