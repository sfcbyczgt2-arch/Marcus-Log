import { describe, expect, it } from "vitest";
import {
  MAX_PDF_UPLOAD_BYTES,
  MAX_PHOTO_UPLOAD_BYTES,
  MAX_SIGNED_URL_SECONDS,
  buildSafeStoragePath,
  clampSignedUrlExpiresIn,
  detectAllowedMimeFromMagicBytes,
  validateUploadedFileBytes,
} from "@/lib/security/upload";

function makeBytes(prefix: number[], totalLength = prefix.length): Uint8Array {
  const buf = new Uint8Array(Math.max(totalLength, prefix.length));
  buf.set(prefix, 0);
  return buf;
}

describe("Upload security (magic bytes, size limits, path hygiene)", () => {
  it("accepts real JPEG, PNG, and PDF headers", () => {
    const jpeg = makeBytes([0xff, 0xd8, 0xff, 0xe0], 64);
    const png = makeBytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 64);
    const pdf = makeBytes([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37], 64);

    expect(detectAllowedMimeFromMagicBytes(jpeg)).toBe("image/jpeg");
    expect(detectAllowedMimeFromMagicBytes(png)).toBe("image/png");
    expect(detectAllowedMimeFromMagicBytes(pdf)).toBe("application/pdf");

    expect(validateUploadedFileBytes(jpeg).ok).toBe(true);
    expect(validateUploadedFileBytes(png).ok).toBe(true);
    expect(validateUploadedFileBytes(pdf).ok).toBe(true);
  });

  it("rejects spoofed HTML, SVG, and executable files even if client claims image/jpeg", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const svg = new TextEncoder().encode("<svg onload=alert(1)></svg>");
    const elf = makeBytes([0x7f, 0x45, 0x4c, 0x46], 64);

    for (const payload of [html, svg, elf]) {
      const res = validateUploadedFileBytes(payload, ["image/jpeg", "image/png", "application/pdf"]);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe("UNSUPPORTED_MAGIC_BYTES");
      }
    }
  });

  it("rejects empty files and disallowed MIME type per endpoint", () => {
    const emptyRes = validateUploadedFileBytes(new Uint8Array(0));
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.code).toBe("EMPTY_FILE");

    const pdf = makeBytes([0x25, 0x50, 0x44, 0x46, 0x2d], 32);
    const disallowed = validateUploadedFileBytes(pdf, ["image/jpeg", "image/png"]);
    expect(disallowed.ok).toBe(false);
    if (!disallowed.ok) expect(disallowed.code).toBe("DISALLOWED_TYPE");
  });

  it("enforces <= 5 MB limit for photos and <= 10 MB limit for PDFs", () => {
    const oversizedPhoto = makeBytes([0xff, 0xd8, 0xff, 0xe0], MAX_PHOTO_UPLOAD_BYTES + 1);
    const photoRes = validateUploadedFileBytes(oversizedPhoto);
    expect(photoRes.ok).toBe(false);
    if (!photoRes.ok) expect(photoRes.code).toBe("FILE_TOO_LARGE");

    const validMaxPdf = makeBytes([0x25, 0x50, 0x44, 0x46, 0x2d], MAX_PDF_UPLOAD_BYTES);
    expect(validateUploadedFileBytes(validMaxPdf).ok).toBe(true);

    const oversizedPdf = makeBytes([0x25, 0x50, 0x44, 0x46, 0x2d], MAX_PDF_UPLOAD_BYTES + 1);
    const pdfRes = validateUploadedFileBytes(oversizedPdf);
    expect(pdfRes.ok).toBe(false);
    if (!pdfRes.ok) expect(pdfRes.code).toBe("FILE_TOO_LARGE");
  });

  it("builds UUID storage paths scoped to userId and clamps signed URL TTL <= 60s", () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const storagePath = buildSafeStoragePath({
      userId,
      category: "canteen",
      extension: "pdf",
    });
    expect(storagePath).toMatch(
      /^11111111-1111-4111-8111-111111111111\/canteen\/[a-f0-9-]+\.pdf$/
    );

    expect(() =>
      buildSafeStoragePath({
        userId: "../other-user",
        category: "canteen",
        extension: "pdf",
      })
    ).toThrow();

    expect(clampSignedUrlExpiresIn(3600)).toBe(MAX_SIGNED_URL_SECONDS);
    expect(clampSignedUrlExpiresIn(undefined)).toBe(MAX_SIGNED_URL_SECONDS);
    expect(clampSignedUrlExpiresIn(30)).toBe(30);
    expect(clampSignedUrlExpiresIn(1)).toBe(10);
  });
});
