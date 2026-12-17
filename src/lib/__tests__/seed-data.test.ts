import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  EDEKA_MATKOVIC_AISLES,
  MARCUS_EXERCISE_CATALOG_SEED,
  MARCUS_RECIPES_SEED,
  MARCUS_USER_SETTINGS_SEED,
} from "@/lib/seed/marcus-seed-data";
import { ensureUserSeeded, seedUserData } from "@/lib/seed/ensure-user-seeded";
import { recipeIngredientSchema } from "@/lib/validation/schemas";

describe("Marcus Seed Data Integrity (SPEC §5)", () => {
  it("matches exact North Star, nutrition, and location parameters", () => {
    expect(MARCUS_USER_SETTINGS_SEED.display_name).toBe("Marcus");
    expect(MARCUS_USER_SETTINGS_SEED.timezone).toBe("Europe/Berlin");
    expect(MARCUS_USER_SETTINGS_SEED.location_lat).toBe(48.798);
    expect(MARCUS_USER_SETTINGS_SEED.location_lon).toBe(9.013);
    expect(MARCUS_USER_SETTINGS_SEED.target_weight_kg).toBe(78.5);
    expect(MARCUS_USER_SETTINGS_SEED.min_ffm_kg).toBe(66.5);
    expect(MARCUS_USER_SETTINGS_SEED.current_ftp_w).toBe(174);
    expect(MARCUS_USER_SETTINGS_SEED.target_ftp_w).toBe(200);
    expect(MARCUS_USER_SETTINGS_SEED.kcal_rest_min).toBe(2050);
    expect(MARCUS_USER_SETTINGS_SEED.kcal_strict_floor).toBe(1950);
    expect(MARCUS_USER_SETTINGS_SEED.protein_target_min_g).toBe(165);
    expect(MARCUS_USER_SETTINGS_SEED.protein_target_max_g).toBe(175);
    expect(MARCUS_USER_SETTINGS_SEED.supermarket_name).toBe(
      "Edeka Matkovic, Höfingen"
    );
    expect(EDEKA_MATKOVIC_AISLES).toHaveLength(6);
  });

  it("contains all 20 exercises across 5 categories with Klimmzüge at Position 1", () => {
    expect(MARCUS_EXERCISE_CATALOG_SEED).toHaveLength(20);

    const byCat = MARCUS_EXERCISE_CATALOG_SEED.reduce<Record<string, number>>(
      (acc, ex) => {
        acc[ex.category] = (acc[ex.category] ?? 0) + 1;
        return acc;
      },
      {}
    );

    expect(byCat).toEqual({
      strength_a: 4,
      strength_b: 4,
      core_finisher: 4,
      cooldown: 4,
      alternative: 4,
    });

    const strengthAFirst = MARCUS_EXERCISE_CATALOG_SEED.find(
      (e) => e.category === "strength_a" && e.order_index === 1
    );
    const strengthBFirst = MARCUS_EXERCISE_CATALOG_SEED.find(
      (e) => e.category === "strength_b" && e.order_index === 1
    );

    expect(strengthAFirst?.name).toBe("Klimmzüge");
    expect(strengthBFirst?.name).toBe("Klimmzüge");
  });

  it("contains all 8 favorite recipes with unique slugs and valid Edeka aisles", () => {
    expect(MARCUS_RECIPES_SEED).toHaveLength(8);
    const slugs = new Set(MARCUS_RECIPES_SEED.map((r) => r.slug));
    expect(slugs.size).toBe(8);

    for (const recipe of MARCUS_RECIPES_SEED) {
      expect(recipe.is_favorite).toBe(true);
      expect(recipe.ingredients_json.length).toBeGreaterThan(0);
      for (const ing of recipe.ingredients_json) {
        expect(() => recipeIngredientSchema.parse(ing)).not.toThrow();
      }
    }
  });
});

describe("Idempotent Seed Engine", () => {
  it("upserts with ignoreDuplicates=true so repeated runs never duplicate or overwrite", async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    const mockClient = {
      from: vi.fn().mockReturnValue({
        upsert: upsertMock,
      }),
    } as unknown as SupabaseClient<Database>;

    const result = await seedUserData(mockClient, "user-uuid-1");
    expect(result).toEqual({
      seededSettings: true,
      seededExercises: 20,
      seededRecipes: 8,
    });

    expect(upsertMock).toHaveBeenCalledTimes(3);
    expect(upsertMock.mock.calls[0][1]).toEqual({
      onConflict: "user_id",
      ignoreDuplicates: true,
    });
    expect(upsertMock.mock.calls[1][1]).toEqual({
      onConflict: "user_id,category,name",
      ignoreDuplicates: true,
    });
    expect(upsertMock.mock.calls[2][1]).toEqual({
      onConflict: "user_id,slug",
      ignoreDuplicates: true,
    });
  });

  it("ensureUserSeeded skips seeding when user_settings already exists", async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    const maybeSingleMock = vi
      .fn()
      .mockResolvedValue({ data: { user_id: "user-uuid-1" }, error: null });

    const mockClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: maybeSingleMock,
          }),
        }),
        upsert: upsertMock,
      }),
    } as unknown as SupabaseClient<Database>;

    await ensureUserSeeded(mockClient, "user-uuid-1");
    expect(maybeSingleMock).toHaveBeenCalledOnce();
    expect(upsertMock).not.toHaveBeenCalled();
  });
});
