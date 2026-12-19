import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const PAYLOAD_VERSION = "v1";

/**
 * Parses a 32-byte AES-256 master key from a 64-char hex string or base64 string.
 */
export function parseMasterKey(raw?: string): Buffer {
  const input = (raw ?? process.env.ENCRYPTION_MASTER_KEY ?? "").trim();
  if (!input) {
    throw new Error(
      "ENCRYPTION_MASTER_KEY ist nicht gesetzt. Erwartet werden 32 Byte (64 Hex-Zeichen oder Base64)."
    );
  }

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(input)) {
    key = Buffer.from(input, "hex");
  } else {
    key = Buffer.from(input, "base64");
  }

  if (key.length !== 32) {
    throw new Error(
      `ENCRYPTION_MASTER_KEY hat eine ungültige Länge (${key.length} Bytes). Erforderlich sind exakt 32 Bytes.`
    );
  }

  return key;
}

/**
 * Builds a canonical Additional Authenticated Data (AAD) string (`user_id:table:column`)
 * to bind AES-256-GCM ciphertexts to a specific owner, table, and column.
 */
export function buildAad(userId: string, table: string, column: string): string {
  const segments = [
    { name: "userId", value: userId },
    { name: "table", value: table },
    { name: "column", value: column },
  ];

  const cleaned = segments.map(({ name, value }) => {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (!trimmed || trimmed.includes(":")) {
      throw new Error(
        `Ungültiges AAD-Segment "${name}". Erwartet wird ein nicht-leerer String ohne Doppelpunkt.`
      );
    }
    return trimmed;
  });

  return cleaned.join(":");
}

function assertValidAad(aad: string): void {
  if (typeof aad !== "string" || aad.trim().length === 0) {
    throw new Error(
      "AAD (Additional Authenticated Data) ist für AES-256-GCM zwingend erforderlich."
    );
  }
}

/**
 * Encrypts a secret string using AES-256-GCM with a mandatory Additional Authenticated Data (AAD) context,
 * e.g. `buildAad(userId, "encrypted_integrations", "ciphertext")` to prevent ciphertext swapping.
 * Output format: `v1:<iv_b64>:<tag_b64>:<ciphertext_b64>`
 */
export function encryptSecret(
  plaintext: string,
  aad: string,
  masterKeyOverride?: string
): string {
  assertValidAad(aad);
  const key = parseMasterKey(masterKeyOverride);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  cipher.setAAD(Buffer.from(aad, "utf8"));

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    PAYLOAD_VERSION,
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

/**
 * Decrypts a payload produced by `encryptSecret`. Throws if format, auth tag, IV, or AAD mismatch.
 */
export function decryptSecret(
  payload: string,
  aad: string,
  masterKeyOverride?: string
): string {
  assertValidAad(aad);
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
    throw new Error("Ungültiges verschlüsseltes Token-Format.");
  }

  const [, ivB64, tagB64, cipherB64] = parts;
  const key = parseMasterKey(masterKeyOverride);
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(cipherB64, "base64");

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error("Ungültige IV- oder AuthTag-Länge im Ciphertext.");
  }

  const decipher = createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}
