// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetUser = vi.fn();
const mockGetClaims = vi.fn();
const mockGetAal = vi.fn();
const mockSignOut = vi.fn();
const mockFrom = vi.fn();
const mockInsert = vi.fn();
const mockRedirect = vi.fn((url: string) => {
  const err = new Error(`NEXT_REDIRECT:${url}`);
  throw err;
});

function buildMockSupabase() {
  mockInsert.mockResolvedValue({ error: null });
  mockFrom.mockImplementation(() => ({
    insert: mockInsert,
    select: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
  }));

  return {
    auth: {
      getUser: mockGetUser,
      getClaims: mockGetClaims,
      signOut: mockSignOut,
      mfa: {
        getAuthenticatorAssuranceLevel: mockGetAal,
      },
    },
    from: mockFrom,
  };
}

let currentSupabase = buildMockSupabase();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => currentSupabase),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => currentSupabase),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

describe("Zero-Trust auth boundaries (proxy, API guard & Server Actions)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.ALLOWED_USER_EMAIL = "marcuspleissner@googlemail.com";
    delete process.env.ALLOWED_USER_ID;

    currentSupabase = buildMockSupabase();
    mockGetClaims.mockResolvedValue({ data: { claims: {} } });
    mockGetAal.mockResolvedValue({
      data: {
        currentLevel: "aal2",
        nextLevel: "aal2",
        currentAuthenticationMethods: [],
      },
    });
    mockSignOut.mockResolvedValue({ error: null });
  });

  describe("proxy()", () => {
    it("returns 401 for unauthenticated API requests, redirects pages to /login, and allows /api/health", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
      const { proxy } = await import("@/proxy");

      const apiRes = await proxy(new NextRequest("http://localhost:3000/api/anything"));
      expect(apiRes.status).toBe(401);

      const pageRes = await proxy(new NextRequest("http://localhost:3000/heute"));
      expect(pageRes.status).toBe(307);
      expect(pageRes.headers.get("location")).toContain("/login");

      const healthRes = await proxy(new NextRequest("http://localhost:3000/api/health"));
      expect(healthRes.status).toBe(200);
    });

    it("returns 403, signs out, and audits auth_allowlist_failed for USER_B on API routes", async () => {
      mockGetUser.mockResolvedValue({
        data: {
          user: { id: "user-b-id", email: "attacker@example.com" },
        },
        error: null,
      });
      const { proxy } = await import("@/proxy");

      const apiRes = await proxy(new NextRequest("http://localhost:3000/api/anything"));
      expect(apiRes.status).toBe(403);
      expect(mockFrom).toHaveBeenCalledWith("security_audit_logs");
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: "user-b-id",
          event_type: "auth_allowlist_failed",
          source: "proxy",
        })
      );
      expect(mockSignOut).toHaveBeenCalledWith({ scope: "local" });

      const pageRes = await proxy(new NextRequest("http://localhost:3000/heute"));
      expect(pageRes.status).toBe(307);
      expect(pageRes.headers.get("location")).toContain("/login?error=forbidden");
    });
  });

  describe("requireAuthorizedApiUser()", () => {
    it("throws AuthError 401 when unauthenticated and 403 for USER_B", async () => {
      const { AuthError, requireAuthorizedApiUser } = await import("@/lib/auth/session");

      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
      await expect(requireAuthorizedApiUser()).rejects.toMatchObject({
        name: AuthError.prototype.name,
        status: 401,
      });

      mockGetUser.mockResolvedValue({
        data: { user: { id: "user-b-id", email: "attacker@example.com" } },
        error: null,
      });
      await expect(requireAuthorizedApiUser()).rejects.toMatchObject({
        status: 403,
      });
      expect(mockFrom).toHaveBeenCalledWith("security_audit_logs");
    });
  });

  describe("Server Actions auth-first enforcement", () => {
    it("rejects unauthenticated callers on line 1 before validation or DB access", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
      const { upsertDailyMode } = await import("@/app/(app)/heute/actions");
      const { updateUserSettingsAction } = await import(
        "@/app/(app)/einstellungen/actions"
      );

      await expect(
        upsertDailyMode({ date: "invalid-date", day_mode: "office" })
      ).rejects.toThrow("NEXT_REDIRECT:/login");
      expect(mockFrom).not.toHaveBeenCalled();

      await expect(
        updateUserSettingsAction({} as Parameters<typeof updateUserSettingsAction>[0])
      ).rejects.toThrow("NEXT_REDIRECT:/login");
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("rejects USER_B before mutating user_settings or daily_context", async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: "user-b-id", email: "attacker@example.com" } },
        error: null,
      });
      const { upsertDailyMode } = await import("@/app/(app)/heute/actions");
      const { updateUserSettingsAction } = await import(
        "@/app/(app)/einstellungen/actions"
      );

      await expect(
        upsertDailyMode({ date: "2026-12-18", day_mode: "office" })
      ).rejects.toThrow("NEXT_REDIRECT:/login?error=forbidden");
      expect(mockFrom).not.toHaveBeenCalledWith("daily_context");
      expect(mockFrom).toHaveBeenCalledWith("security_audit_logs");

      mockFrom.mockClear();

      await expect(
        updateUserSettingsAction({} as Parameters<typeof updateUserSettingsAction>[0])
      ).rejects.toThrow("NEXT_REDIRECT:/login?error=forbidden");
      expect(mockFrom).not.toHaveBeenCalledWith("user_settings");
      expect(mockFrom).toHaveBeenCalledWith("security_audit_logs");
    });

    it("rejects injected unknown fields from an authorized caller without echoing keys or touching DB", async () => {
      mockGetUser.mockResolvedValue({
        data: {
          user: { id: "marcus-id", email: "marcuspleissner@googlemail.com" },
        },
        error: null,
      });
      const { upsertDailyMode } = await import("@/app/(app)/heute/actions");
      const { updateUserSettingsAction } = await import(
        "@/app/(app)/einstellungen/actions"
      );

      const dailyRes = await upsertDailyMode({
        date: "2026-12-18",
        day_mode: "office",
        user_id: "evil-override-key",
      } as unknown as Parameters<typeof upsertDailyMode>[0]);

      expect(dailyRes.ok).toBe(false);
      expect(dailyRes.error).toBe(
        "Ungültige Eingabe: Unbekannte Felder sind nicht erlaubt."
      );
      expect(dailyRes.error).not.toContain("user_id");
      expect(mockFrom).not.toHaveBeenCalled();

      const settingsRes = await updateUserSettingsAction({
        display_name: "Marcus",
        user_id: "evil-override-key",
      } as unknown as Parameters<typeof updateUserSettingsAction>[0]);

      expect(settingsRes.ok).toBe(false);
      expect(settingsRes.error).toBe(
        "Ungültige Eingabe: Unbekannte Felder sind nicht erlaubt."
      );
      expect(settingsRes.error).not.toContain("user_id");
      expect(mockFrom).not.toHaveBeenCalled();
    });
  });

  describe("proxy() fail-closed on missing config", () => {
    it("returns 503 for API routes and redirects protected pages to /login?error=unavailable", async () => {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      const { proxy } = await import("@/proxy");

      const apiRes = await proxy(new NextRequest("http://localhost:3000/api/anything"));
      expect(apiRes.status).toBe(503);

      const healthRes = await proxy(new NextRequest("http://localhost:3000/api/health"));
      expect(healthRes.status).toBe(503);

      const pageRes = await proxy(new NextRequest("http://localhost:3000/heute"));
      expect(pageRes.status).toBe(307);
      expect(pageRes.headers.get("location")).toContain("/login?error=unavailable");

      const loginRes = await proxy(new NextRequest("http://localhost:3000/login"));
      expect(loginRes.status).toBe(200);
    });
  });
});
