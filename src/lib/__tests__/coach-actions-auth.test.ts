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
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        })),
      })),
    })),
    update: vi.fn(),
    delete: vi.fn(),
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

describe("Review & Coach Server Actions auth & IDOR boundaries (M4)", () => {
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

  it("rejects unauthenticated callers on line 1", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const actions = await import("@/app/(app)/review/actions");

    await expect(
      actions.extractPaperScanOcrAction(new FormData())
    ).rejects.toThrow("NEXT_REDIRECT:/login");
    await expect(actions.runCoachCouncilAction({})).rejects.toThrow(
      "NEXT_REDIRECT:/login"
    );
    await expect(actions.activateWeeklyPlanAction({})).rejects.toThrow(
      "NEXT_REDIRECT:/login"
    );
    await expect(actions.askCoachFollowUpAction({})).rejects.toThrow(
      "NEXT_REDIRECT:/login"
    );
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects USER_B and writes security_audit_logs", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-b-id", email: "attacker@example.com" } },
      error: null,
    });
    const actions = await import("@/app/(app)/review/actions");

    await expect(actions.runCoachCouncilAction({})).rejects.toThrow(
      "NEXT_REDIRECT:/login?error=forbidden"
    );
    expect(mockFrom).toHaveBeenCalledWith("security_audit_logs");
  });

  it("blocks foreign referenced_plan_id (IDOR) with 403", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          email: "marcuspleissner@googlemail.com",
        },
      },
      error: null,
    });
    const actions = await import("@/app/(app)/review/actions");

    const res = await actions.runCoachCouncilAction({
      weekly_notes: "Alles gut",
      symptom_status: "symptom_free",
      referenced_plan_id: "99999999-9999-4999-8999-999999999999",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(403);
    }
  });

  it("rejects spoofed paper scan upload and unknown keys before touching storage", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          email: "marcuspleissner@googlemail.com",
        },
      },
      error: null,
    });
    const actions = await import("@/app/(app)/review/actions");

    const formData = new FormData();
    formData.append(
      "file",
      new File(["<svg onload=alert(1)></svg>"], "scan.jpg", {
        type: "image/jpeg",
      })
    );
    const ocrRes = await actions.extractPaperScanOcrAction(formData);
    expect(ocrRes.ok).toBe(false);
    if (!ocrRes.ok) {
      expect(ocrRes.status).toBe(400);
    }
    expect(currentSupabase.storage.from).not.toHaveBeenCalled();

    const followUpRes = await actions.askCoachFollowUpAction({
      question: "Wie soll ich planen?",
      injected_role: "admin",
    });
    expect(followUpRes.ok).toBe(false);
    if (!followUpRes.ok) {
      expect(followUpRes.status).toBe(400);
    }
  });
});
