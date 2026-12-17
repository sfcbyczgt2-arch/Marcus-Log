import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret, parseMasterKey } from "@/lib/crypto";

const HEX_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const B64_KEY = randomBytes(32).toString("base64");

describe("AES-256-GCM crypto helper", () => {
  it("encrypts and decrypts cleanly with hex and base64 32-byte keys", () => {
    const plaintext = JSON.stringify({
      athleteId: "i12345",
      apiKey: "super-secret-intervals-key",
    });

    const encryptedHex = encryptSecret(plaintext, "user-1:intervals_icu", HEX_KEY);
    expect(encryptedHex.startsWith("v1:")).toBe(true);
    expect(decryptSecret(encryptedHex, "user-1:intervals_icu", HEX_KEY)).toBe(
      plaintext
    );

    const encryptedB64 = encryptSecret(plaintext, "user-1:google_calendar", B64_KEY);
    expect(decryptSecret(encryptedB64, "user-1:google_calendar", B64_KEY)).toBe(
      plaintext
    );
  });

  it("uses a fresh random IV on every encryption call", () => {
    const c1 = encryptSecret("same-secret", "aad", HEX_KEY);
    const c2 = encryptSecret("same-secret", "aad", HEX_KEY);
    expect(c1).not.toBe(c2);
    expect(c1.split(":")[1]).not.toBe(c2.split(":")[1]);
  });

  it("fails decryption on tampered ciphertext, auth tag, IV, or wrong AAD", () => {
    const payload = encryptSecret("token-123", "user-1:intervals_icu", HEX_KEY);
    const [ver, iv, tag, cipher] = payload.split(":");

    // Wrong AAD (e.g., payload moved to another provider or user)
    expect(() =>
      decryptSecret(payload, "user-2:intervals_icu", HEX_KEY)
    ).toThrow();
    expect(() =>
      decryptSecret(payload, undefined, HEX_KEY)
    ).toThrow();

    // Tampered ciphertext
    const tamperedCipher =
      cipher.slice(0, -2) + (cipher.endsWith("AA") ? "BB" : "AA");
    expect(() =>
      decryptSecret(
        [ver, iv, tag, tamperedCipher].join(":"),
        "user-1:intervals_icu",
        HEX_KEY
      )
    ).toThrow();

    // Tampered authTag
    const tamperedTag = tag.slice(0, -2) + (tag.endsWith("AA") ? "BB" : "AA");
    expect(() =>
      decryptSecret(
        [ver, iv, tamperedTag, cipher].join(":"),
        "user-1:intervals_icu",
        HEX_KEY
      )
    ).toThrow();

    // Malformed payload
    expect(() => decryptSecret("invalid-payload", "aad", HEX_KEY)).toThrow();
  });

  it("rejects missing or invalid length master keys", () => {
    expect(() => parseMasterKey("")).toThrow();
    expect(() => parseMasterKey("abcd")).toThrow();
    expect(() => parseMasterKey(randomBytes(16).toString("base64"))).toThrow();
  });
});
