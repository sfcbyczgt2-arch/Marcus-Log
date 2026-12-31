import crypto from "node:crypto";

export const MAX_PHOTO_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB (SECURITY.md §5)
export const MAX_PDF_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB (SECURITY.md §5)
export const MAX_SIGNED_URL_SECONDS = 60; // <= 60s (SECURITY.md §5)

export type AllowedUploadMime = "image/jpeg" | "image/png" | "application/pdf";

export type UploadValidationResult =
  | {
      ok: true;
      mimeType: AllowedUploadMime;
      extension: "jpg" | "png" | "pdf";
      byteLength: number;
    }
  | {
      ok: false;
      code:
        | "EMPTY_FILE"
        | "FILE_TOO_LARGE"
        | "UNSUPPORTED_MAGIC_BYTES"
        | "DISALLOWED_TYPE";
      message: string;
    };

const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

function matchesPrefix(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

/**
 * Detects real MIME type strictly from leading magic bytes (ignores client Content-Type & filename).
 */
export function detectAllowedMimeFromMagicBytes(
  bytes: Uint8Array
): AllowedUploadMime | null {
  if (matchesPrefix(bytes, JPEG_MAGIC)) return "image/jpeg";
  if (matchesPrefix(bytes, PNG_MAGIC)) return "image/png";
  if (matchesPrefix(bytes, PDF_MAGIC)) return "application/pdf";
  return null;
}

function extensionForMime(mime: AllowedUploadMime): "jpg" | "png" | "pdf" {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "application/pdf":
      return "pdf";
  }
}

/**
 * Validates raw uploaded file bytes against SECURITY.md §5:
 * - Magic-bytes check (JPEG / PNG / PDF only)
 * - Strict size limits: <= 5 MB for photos, <= 10 MB for PDFs
 * - Optional restriction of allowed MIME types per endpoint
 */
export function validateUploadedFileBytes(
  bytes: Uint8Array,
  allowedMimes: readonly AllowedUploadMime[] = [
    "image/jpeg",
    "image/png",
    "application/pdf",
  ]
): UploadValidationResult {
  if (bytes.length === 0) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      message: "Die hochgeladene Datei ist leer.",
    };
  }

  // Fast upper-bound rejection before deep inspection
  if (bytes.length > MAX_PDF_UPLOAD_BYTES) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      message: "Datei ist zu groß (max. 10 MB für PDFs, max. 5 MB für Fotos).",
    };
  }

  const detectedMime = detectAllowedMimeFromMagicBytes(bytes);
  if (!detectedMime) {
    return {
      ok: false,
      code: "UNSUPPORTED_MAGIC_BYTES",
      message:
        "Ungültiges Dateiformat. Es werden ausschließlich echte JPEG-, PNG- oder PDF-Dateien akzeptiert.",
    };
  }

  if (!allowedMimes.includes(detectedMime)) {
    return {
      ok: false,
      code: "DISALLOWED_TYPE",
      message: "Dieser Dateityp ist für diesen Upload nicht freigegeben.",
    };
  }

  const maxBytes =
    detectedMime === "application/pdf"
      ? MAX_PDF_UPLOAD_BYTES
      : MAX_PHOTO_UPLOAD_BYTES;

  if (bytes.length > maxBytes) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      message:
        detectedMime === "application/pdf"
          ? "PDF ist zu groß (max. 10 MB)."
          : "Foto ist zu groß (max. 5 MB).",
    };
  }

  return {
    ok: true,
    mimeType: detectedMime,
    extension: extensionForMime(detectedMime),
    byteLength: bytes.length,
  };
}

const SAFE_UUID_SEGMENT = /^[a-f0-9-]{8,64}$/i;
const SAFE_CATEGORY_SEGMENT = /^[a-z0-9_-]{2,32}$/;

/**
 * Generates a collision-free, user-scoped storage path without using any client-supplied filename.
 * Format: `<userId>/<category>/<uuid>.<ext>`
 */
export function buildSafeStoragePath(params: {
  userId: string;
  category: "canteen" | "fridge" | "paper-scan";
  extension: "jpg" | "png" | "pdf";
}): string {
  if (!SAFE_UUID_SEGMENT.test(params.userId)) {
    throw new Error("Ungültige userId für Storage-Pfad.");
  }
  if (!SAFE_CATEGORY_SEGMENT.test(params.category)) {
    throw new Error("Ungültige Kategorie für Storage-Pfad.");
  }
  const id = crypto.randomUUID();
  return `${params.userId}/${params.category}/${id}.${params.extension}`;
}

/**
 * Clamps signed URL lifetime to the SECURITY.md §5 ceiling (max 60 seconds).
 */
export function clampSignedUrlExpiresIn(requestedSeconds?: number): number {
  if (!requestedSeconds || !Number.isFinite(requestedSeconds)) {
    return MAX_SIGNED_URL_SECONDS;
  }
  return Math.max(10, Math.min(MAX_SIGNED_URL_SECONDS, Math.floor(requestedSeconds)));
}
