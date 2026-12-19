import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import {
  buildAad,
  decryptSecret,
  encryptSecret,
  parseMasterKey,
} from "@/lib/crypto";

const HEX_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const B64_KEY = randomBytes(32).toString("base64");

describe("AES-256-GCM crypto helper", () => {
  it("builds canonical AAD and rejects invalid segments", () => {
    expect(buildAad("user-1", "encrypted_integrations", "ciphertext")).toBe(
      "user-1:encrypted_integrations:ciphertext"
    );
    expect(() => buildAad("", "tbl", "col")).toThrow();
    expect(() => buildAad("user:1", "tbl", "col")).toThrow();
    expect(() => buildAad("user-1", "  ", "col")).toThrow();
  });

  it("encrypts and decrypts cleanly with hex and base64 32-byte keys", () => {
    const plaintext = JSON.stringify({
      athleteId: "i12345",
      apiKey: "super-secret-intervals-key",
    });
    const aad = buildAad("user-1", "encrypted_integrations", "encrypted_payload");

    const encryptedHex = encryptSecret(plaintext, aad, HEX_KEY);
    expect(encryptedHex.startsWith("v1:")).toBe(true);
    expect(decryptSecret(encryptedHex, aad, HEX_KEY)).toBe(plaintext);

    const aadCal = buildAad("user-1", "google_calendar", "encrypted_payload");
    const encryptedB64 = encryptSecret(plaintext, aadCal, B64_KEY);
    expect(decryptSecret(encryptedB64, aadCal, B64_KEY)).toBe(plaintext);
  });

  it("uses a fresh random IV on every encryption call", () => {
    const aad = buildAad("user-1", "encrypted_integrations", "encrypted_payload");
    const c1 = encryptSecret("same-secret", aad, HEX_KEY);
    const c2 = encryptSecret("same-secret", aad, HEX_KEY);
    expect(c1).not.toBe(c2);
    expect(c1.split(":")[1]).not.toBe(c2.split(":")[1]);
  });

  it("rejects empty AAD on both encrypt and decrypt", () => {
    const aad = buildAad("user-1", "encrypted_integrations", "encrypted_payload");
    const payload = encryptSecret("token-123", aad, HEX_KEY);

    expect(() => encryptSecret("token-123", "", HEX_KEY)).toThrow();
    expect(() => encryptSecret("token-123", "   ", HEX_KEY)).toThrow();
    expect(() => decryptSecret(payload, "", HEX_KEY)).toThrow();
    expect(() => decryptSecret(payload, "   ", HEX_KEY)).toThrow();
  });

  it("fails decryption on tampered ciphertext, auth tag, IV, or wrong AAD", () => {
    const aad = buildAad("user-1", "encrypted_integrations", "encrypted_payload");
    const wrongAad = buildAad("user-2", "encrypted_integrations", "encrypted_payload");
    const payload = encryptSecret("token-123", aad, HEX_KEY);
    const [ver, iv, tag, cipher] = payload.split(":");

    // Wrong AAD (e.g., payload moved to another user or table)
    expect(() => decryptSecret(payload, wrongAad, HEX_KEY)).toThrow();

    // Tampered ciphertext
    const tamperedCipher =
      cipher.slice(0, -2) + (cipher.endsWith("AA") ? "BB" : "AA");
    expect(() =>
      decryptSecret([ver, iv, tag, tamperedCipher].join(":"), aad, HEX_KEY)
    ).toThrow();

    // Tampered authTag
    const tamperedTag = tag.slice(0, -2) + (tag.endsWith("AA") ? "BB" : "AA");
    expect(() =>
      decryptSecret([ver, iv, tamperedTag, cipher].join(":"), aad, HEX_KEY)
    ).toThrow();

    // Malformed payload
    expect(() => decryptSecret("invalid-payload", aad, HEX_KEY)).toThrow();
  });

  it("rejects missing or invalid length master keys", () => {
    expect(() => parseMasterKey("")).toThrow();
    expect(() => parseMasterKey("abcd")).toThrow();
    expect(() => parseMasterKey(randomBytes(16).toString("base64"))).toThrow();
  });
});
