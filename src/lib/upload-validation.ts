import path from "node:path";

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
};

const ALLOWED_IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);
export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_AUDIO_MIME_TO_EXT: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
};
const ALLOWED_AUDIO_EXTS = new Set([
  "mp3",
  "wav",
  "m4a",
  "aac",
  "ogg",
  "flac",
]);
export const MAX_AUDIO_UPLOAD_BYTES = 50 * 1024 * 1024;

export type ImageUploadValidation =
  | { ok: true; ext: string }
  | { ok: false; error: string };

export type AudioUploadValidation =
  | { ok: true; ext: string }
  | { ok: false; error: string };

/**
 * Validates uploaded image MIME type, extension, and size (<= 10 MB).
 * Returns a normalized safe extension on success.
 */
export function validateImageUpload(file: File): ImageUploadValidation {
  if (!file || file.size === 0) {
    return { ok: false, error: "Empty file" };
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, error: "Image file too large (max 10MB)" };
  }

  const rawExt = path.extname(file.name).replace(/^\./, "").toLowerCase();
  const mime = (file.type || "").toLowerCase();

  if (mime && ALLOWED_IMAGE_MIME_TO_EXT[mime]) {
    return { ok: true, ext: ALLOWED_IMAGE_MIME_TO_EXT[mime] };
  }
  if (!mime && ALLOWED_IMAGE_EXTS.has(rawExt)) {
    return { ok: true, ext: rawExt === "jpeg" ? "jpg" : rawExt };
  }

  return {
    ok: false,
    error: "Unsupported image format. Please upload PNG, JPG, or WebP.",
  };
}

export function validateAudioUpload(file: File): AudioUploadValidation {
  if (!file || file.size === 0) {
    return { ok: false, error: "Empty file" };
  }
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
    return { ok: false, error: "Audio file too large (max 50MB)" };
  }

  const rawExt = path.extname(file.name).replace(/^\./, "").toLowerCase();
  const mime = (file.type || "").toLowerCase();
  if (mime && ALLOWED_AUDIO_MIME_TO_EXT[mime]) {
    return { ok: true, ext: ALLOWED_AUDIO_MIME_TO_EXT[mime] };
  }
  if (!mime && ALLOWED_AUDIO_EXTS.has(rawExt)) {
    return { ok: true, ext: rawExt };
  }
  if (ALLOWED_AUDIO_EXTS.has(rawExt)) {
    return { ok: true, ext: rawExt };
  }

  return {
    ok: false,
    error: "Unsupported audio format. Please upload MP3, WAV, M4A, AAC, OGG, or FLAC.",
  };
}

/**
 * Checks whether a stored upload path stays strictly within UPLOAD_DIR.
 */
export function isSafeUploadPath(
  targetPath: string,
  uploadDir = process.env.UPLOAD_DIR || "./uploads"
): boolean {
  const resolved = path.resolve(targetPath);
  const resolvedRoot = path.resolve(uploadDir);
  return resolved === resolvedRoot || resolved.startsWith(resolvedRoot + path.sep);
}
