import { describe, expect, it } from "vitest";
import { isAllowedUser, isPasskeyAmr } from "@/lib/auth/allowlist";

describe("Single-User Allowlist guard", () => {
  const baseEnv = { allowedEmail: "marcuspleissner@googlemail.com" };

  it("allows matching email regardless of casing or surrounding spaces", () => {
    expect(
      isAllowedUser(
        { id: "user-123", email: "  MarcusPleissner@Googlemail.COM " },
        baseEnv
      )
    ).toBe(true);
  });

  it("rejects any other email address", () => {
    expect(
      isAllowedUser(
        { id: "user-999", email: "other@example.com" },
        baseEnv
      )
    ).toBe(false);
    expect(isAllowedUser({ id: "user-999", email: null }, baseEnv)).toBe(false);
    expect(isAllowedUser(null, baseEnv)).toBe(false);
  });

  it("fails closed when ALLOWED_USER_EMAIL is missing or empty", () => {
    expect(
      isAllowedUser(
        { id: "user-123", email: "marcuspleissner@googlemail.com" },
        { allowedEmail: "" }
      )
    ).toBe(false);
    expect(
      isAllowedUser(
        { id: "user-123", email: "marcuspleissner@googlemail.com" },
        {}
      )
    ).toBe(false);
  });

  it("requires matching userId when ALLOWED_USER_ID is configured", () => {
    const strictEnv = {
      allowedEmail: "marcuspleissner@googlemail.com",
      allowedUserId: "uuid-marcus-1",
    };

    expect(
      isAllowedUser(
        { id: "uuid-marcus-1", email: "marcuspleissner@googlemail.com" },
        strictEnv
      )
    ).toBe(true);

    expect(
      isAllowedUser(
        { id: "uuid-other-2", email: "marcuspleissner@googlemail.com" },
        strictEnv
      )
    ).toBe(false);
  });
});

describe("Passkey AMR detection", () => {
  it("detects WebAuthn and passkey authentication methods", () => {
    expect(isPasskeyAmr([{ method: "mfa/webauthn", timestamp: 1 }])).toBe(true);
    expect(isPasskeyAmr(["webauthn"])).toBe(true);
    expect(isPasskeyAmr([{ method: "passkey" }])).toBe(true);
  });

  it("returns false for password-only or empty AMR claims", () => {
    expect(isPasskeyAmr([{ method: "password", timestamp: 1 }])).toBe(false);
    expect(isPasskeyAmr(["password"])).toBe(false);
    expect(isPasskeyAmr(null)).toBe(false);
    expect(isPasskeyAmr([])).toBe(false);
  });
});
