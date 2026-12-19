export interface AllowlistSubject {
  id?: string | null;
  email?: string | null;
}

export interface AllowlistConfig {
  allowedEmail?: string;
  allowedUserId?: string;
}

export function getAllowlistConfig(): AllowlistConfig {
  return {
    allowedEmail: process.env.ALLOWED_USER_EMAIL,
    allowedUserId: process.env.ALLOWED_USER_ID,
  };
}

/**
 * Hard Single-User Allowlist check.
 * Fails closed when ALLOWED_USER_EMAIL is missing or blank.
 * If ALLOWED_USER_ID is also configured, both email and userId must match.
 */
export function isAllowedUser(
  subject: AllowlistSubject | null | undefined,
  config: AllowlistConfig = getAllowlistConfig()
): boolean {
  if (!subject) return false;

  const expectedEmail = (config.allowedEmail ?? "").trim().toLowerCase();
  if (!expectedEmail) {
    return false;
  }

  const actualEmail = (subject.email ?? "").trim().toLowerCase();
  if (!actualEmail || actualEmail !== expectedEmail) {
    return false;
  }

  const expectedUserId = (config.allowedUserId ?? "").trim();
  if (expectedUserId) {
    const actualUserId = (subject.id ?? "").trim();
    if (!actualUserId || actualUserId !== expectedUserId) {
      return false;
    }
  }

  return true;
}

/**
 * Checks whether the session AMR array indicates a WebAuthn/Passkey authentication.
 */
export function isPasskeyAmr(amr: unknown): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((entry) => {
    const method =
      typeof entry === "string"
        ? entry
        : typeof entry === "object" && entry !== null && "method" in entry
          ? String((entry as { method: unknown }).method)
          : "";
    const normalized = method.toLowerCase();
    return normalized.includes("webauthn") || normalized.includes("passkey");
  });
}
