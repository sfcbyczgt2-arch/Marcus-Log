import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeFirst10MinAvgWatts } from "@/lib/integrations/intervals-icu";
import { resolveHeutePhaseAndOrder } from "@/lib/heute/prioritization";
import {
  intervalsIcuConnectSchema,
  quickLogInputSchema,
  quickMealPresetInputSchema,
} from "@/lib/validation/schemas";

const mockRequireAuthorizedUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  requireAuthorizedUser: (...args: unknown[]) =>
    mockRequireAuthorizedUser(...args),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import {
  saveIntervalsIcuAction,
  disconnectIntegrationAction,
} from "@/app/(app)/einstellungen/integration-actions";
import { saveQuickLogAction } from "@/app/(app)/heute/actions";

describe("Intervals.icu warm-up, Heute prioritization & Server Action boundaries", () => {
  beforeEach(() => {
    mockRequireAuthorizedUser.mockReset();
  });

  it("computes first 10 minutes average watts only when >= 60 samples exist", () => {
    expect(computeFirst10MinAvgWatts(Array(50).fill(90))).toBeNull();
    const samples = [
      ...Array(600).fill(90),
      ...Array(600).fill(180),
    ];
    expect(computeFirst10MinAvgWatts(samples)).toBe(90);
  });

  it("prioritizes Heute sections adaptively by Berlin hour and workout completion", () => {
    const morning = resolveHeutePhaseAndOrder({
      berlinHour: 8,
      workoutCompletedToday: false,
    });
    expect(morning.phase).toBe("morning");
    expect(morning.order[0]).toBe("nutrition_compass");

    const afternoon = resolveHeutePhaseAndOrder({
      berlinHour: 15,
      workoutCompletedToday: false,
    });
    expect(afternoon.phase).toBe("afternoon");
    expect(afternoon.order[0]).toBe("today_workout");

    const evening = resolveHeutePhaseAndOrder({
      berlinHour: 21,
      workoutCompletedToday: false,
    });
    expect(evening.phase).toBe("evening");
    expect(evening.order[0]).toBe("quick_log");

    const doneEarly = resolveHeutePhaseAndOrder({
      berlinHour: 13,
      workoutCompletedToday: true,
    });
    expect(doneEarly.phase).toBe("evening");
    expect(doneEarly.order[0]).toBe("quick_log");
  });

  it("rejects unauthenticated Server Action calls on line 1", async () => {
    mockRequireAuthorizedUser.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    await expect(
      saveIntervalsIcuAction({ athlete_id: "i12345", api_key: "abcdefghij" })
    ).rejects.toThrow("UNAUTHORIZED");

    mockRequireAuthorizedUser.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    await expect(
      disconnectIntegrationAction({ provider: "intervals_icu" })
    ).rejects.toThrow("UNAUTHORIZED");

    mockRequireAuthorizedUser.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    await expect(
      saveQuickLogAction({
        date: "2026-12-30",
        rpe: 7,
        compliance_kcal: true,
        compliance_protein: true,
        compliance_no_leftovers: true,
        completed: true,
      })
    ).rejects.toThrow("UNAUTHORIZED");
  });

  it("enforces .strict() Zod schemas on M2 inputs", () => {
    expect(
      intervalsIcuConnectSchema.safeParse({
        athlete_id: "i12345",
        api_key: "valid_api_key_123",
        extra: true,
      }).success
    ).toBe(false);

    expect(
      quickLogInputSchema.safeParse({
        date: "2026-12-30",
        rpe: 11,
        compliance_kcal: true,
        compliance_protein: true,
        compliance_no_leftovers: true,
        completed: true,
      }).success
    ).toBe(false);

    expect(
      quickMealPresetInputSchema.safeParse({
        date: "2026-12-30",
        preset: "skyr_bowl",
        user_id: "foreign",
      }).success
    ).toBe(false);
  });
});
