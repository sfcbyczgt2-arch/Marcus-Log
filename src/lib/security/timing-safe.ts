import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;

export function hashBearerTokenSha256(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Constant-time comparison for machine secrets (e.g. CRON_SECRET).
 * Hashes both inputs to fixed 32-byte SHA-256 digests so secret length cannot leak.
 */
export function timingSafeSecretEqual(
  provided: string,
  expected: string
): boolean {
  if (!provided || !expected) return false;
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

/**
 * Constant-time comparison of a plaintext bearer token against a stored SHA-256 hex hash.
 */
export function timingSafeSha256HexEqual(
  providedToken: string,
  expectedSha256Hex: string
): boolean {
  if (!providedToken || !expectedSha256Hex) return false;
  if (!SHA256_HEX_REGEX.test(expectedSha256Hex)) return false;

  const providedDigest = createHash("sha256")
    .update(providedToken, "utf8")
    .digest();
  const expectedDigest = Buffer.from(expectedSha256Hex, "hex");
  if (providedDigest.length !== expectedDigest.length) return false;

  return timingSafeEqual(providedDigest, expectedDigest);
}
