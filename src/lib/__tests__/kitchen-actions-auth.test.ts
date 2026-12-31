// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockGetClaims = vi.fn();
const mockGetAal = vi.fn();
const mockSignOut = vi.fn();
const mockFrom = vi.fn();
const mockInsert = vi.fn();
const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

function buildMockSupabase() {
  mockInsert.mockResolvedValue({ error: null });
  mockFrom.mockImplementation((table: string) => ({
    insert: mockInsert,
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: vi.fn().mockResolvedValue({
          data:
            table === "user_settings"
              ? { user_id: "11111111-1111-4111-8111-111111111111" }
              : null,
          error: null,
        }),
      })),
    })),
    update: vi.fn(),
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
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(),
        remove: vi.fn(),
      })),
    },
  };
}

let currentSupabase = buildMockSupabase();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => currentSupabase),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

describe("Küche Server Actions auth & validation boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it("rejects unauthenticated callers on line 1 before validation or DB access", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const actions = await import("@/app/(app)/kueche/actions");

    await expect(actions.analyzeCanteenTextAction({})).rejects.toThrow(
      "NEXT_REDIRECT:/login"
    );
    await expect(
      actions.analyzeCanteenUploadAction(new FormData())
    ).rejects.toThrow("NEXT_REDIRECT:/login");
    await expect(
      actions.generateAdhocRecipeAction(new FormData())
    ).rejects.toThrow("NEXT_REDIRECT:/login");
    await expect(actions.addCustomShoppingItemAction({})).rejects.toThrow(
      "NEXT_REDIRECT:/login"
    );
    await expect(actions.generateWeeklyMealPlanAction()).rejects.toThrow(
      "NEXT_REDIRECT:/login"
    );
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects USER_B and records auth_allowlist_failed audit log", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-b-id", email: "attacker@example.com" } },
      error: null,
    });
    const actions = await import("@/app/(app)/kueche/actions");

    await expect(
      actions.logCanteenDishToTodayAction({
        date: "2026-12-31",
        title: "Test",
        est_kcal: 500,
        est_protein_g: 40,
      })
    ).rejects.toThrow("NEXT_REDIRECT:/login?error=forbidden");

    expect(mockFrom).toHaveBeenCalledWith("security_audit_logs");
  });

  it("rejects spoofed magic-bytes upload even for authorized user without calling storage", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          email: "marcuspleissner@googlemail.com",
        },
      },
      error: null,
    });
    const actions = await import("@/app/(app)/kueche/actions");

    const formData = new FormData();
    const fakePdf = new File(
      ["<html><script>alert(1)</script></html>"],
      "speiseplan.pdf",
      { type: "application/pdf" }
    );
    formData.append("file", fakePdf);

    const res = await actions.analyzeCanteenUploadAction(formData);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.error).toContain("JPEG-, PNG- oder PDF-Dateien");
    }
    expect(currentSupabase.storage.from).not.toHaveBeenCalled();
  });

  it("rejects unknown injected keys in canteen text & shopping item actions", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          email: "marcuspleissner@googlemail.com",
        },
      },
      error: null,
    });
    const actions = await import("@/app/(app)/kueche/actions");

    const canteenRes = await actions.analyzeCanteenTextAction({
      menu_text: "Hähnchenbrust mit Gemüse und Rosmarinkartoffeln",
      user_id: "evil-override",
    });
    expect(canteenRes.ok).toBe(false);
    if (!canteenRes.ok) {
      expect(canteenRes.status).toBe(400);
    }

    const itemRes = await actions.addCustomShoppingItemAction({
      name: "Skyr",
      amount: "500 g",
      aisle: "3. Kühlung / Molki",
      is_admin: true,
    });
    expect(itemRes.ok).toBe(false);
    if (!itemRes.ok) {
      expect(itemRes.status).toBe(400);
    }
  });
});
