import { describe, expect, it, vi } from "vitest";
import {
  mapSafeSupabaseAuthError,
  toSafeClientError,
} from "@/lib/security/errors";
import { sanitizeAuditMetadata } from "@/lib/security/audit-log";
import {
  checkRateLimit,
  resetRateLimitStoreForTests,
} from "@/lib/security/rate-limit";
import {
  hashBearerTokenSha256,
  timingSafeSecretEqual,
  timingSafeSha256HexEqual,
} from "@/lib/security/timing-safe";
import {
  toExerciseCatalogDto,
  toRecipeFavoriteDto,
  toUserSettingsFormDto,
} from "@/lib/dto";

describe("Zero-Trust security primitives", () => {
  it("never leaks raw Postgres or Supabase errors to clients", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const rawPgError = {
      code: "23505",
      message:
        'duplicate key value violates unique constraint "user_settings_pkey"',
    };

    const safeMsg = toSafeClientError(
      rawPgError,
      "Einstellungen konnten nicht gespeichert werden.",
      "test_ctx"
    );
    expect(safeMsg).toBe("Einstellungen konnten nicht gespeichert werden.");
    expect(safeMsg).not.toContain("23505");
    expect(safeMsg).not.toContain("user_settings_pkey");
    spy.mockRestore();

    const unknownAuth = mapSafeSupabaseAuthError(
      new Error("SELECT * FROM auth.users failed: secret-leak"),
      "login"
    );
    expect(unknownAuth).not.toContain("secret-leak");
    expect(unknownAuth).not.toContain("auth.users");

    expect(
      mapSafeSupabaseAuthError({ code: "passkey_disabled" }, "passkey")
    ).toContain("Authentication → Passkeys");
  });

  it("strips sensitive keys and truncates long strings in audit metadata", () => {
    const cleaned = sanitizeAuditMetadata({
      path: "/api/test",
      field: "google_keep_list_url",
      access_token: "secret-abc",
      apiKey: "gemini-key",
      secret: "shh",
      user_email: "marcus@example.com",
      cookie: "sb-auth=xyz",
      jwt: "eyJ...",
      cipher: "v1:a:b:c",
      longNote: "x".repeat(250),
      count: 3,
      ok: true,
    });

    expect(cleaned).toEqual({
      path: "/api/test",
      field: "google_keep_list_url",
      longNote: "x".repeat(120),
      count: 3,
      ok: true,
    });
  });

  it("excludes internal DB metadata from serialized RSC DTOs", () => {
    const settingsDto = toUserSettingsFormDto({
      display_name: "Marcus",
      timezone: "Europe/Berlin",
      target_weight_kg: 78.5,
      min_ffm_kg: 66.5,
      target_kfa_pct: 14,
      current_ftp_w: 174,
      target_ftp_w: 200,
      kcal_rest_min: 2050,
      kcal_rest_max: 2150,
      kcal_strict_floor: 1950,
      kcal_strength_min: 2200,
      kcal_strength_max: 2300,
      kcal_bike_min: 2400,
      kcal_bike_max: 2500,
      protein_target_min_g: 165,
      protein_target_max_g: 175,
      protein_floor_g: 160,
      google_keep_list_url: null,
      supermarket_name: "Edeka",
      supermarket_aisle_order_json: [],
      location_label: "Leonberg",
      location_lat: 48.8,
      location_lon: 9.0,
      min_ride_hours: 2,
      outdoor_score_threshold: 70,
      sleep_guard_start: "20:00",
      sleep_guard_end: "06:00",
      medical_orthopedic_notes: null,
      equipment_notes: null,
      theme_preference: "system",
      user_id: "should-not-leak",
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    } as Parameters<typeof toUserSettingsFormDto>[0]);

    expect("user_id" in settingsDto).toBe(false);
    expect("created_at" in settingsDto).toBe(false);
    expect("updated_at" in settingsDto).toBe(false);

    const exDto = toExerciseCatalogDto({
      id: "ex-1",
      category: "strength_a",
      order_index: 1,
      name: "Klimmzüge",
      default_sets: 4,
      default_reps_or_duration: "10",
      rest_seconds: 120,
      current_load_or_level: null,
      target_progression: null,
      technique_cues: null,
      user_id: "should-not-leak",
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    } as Parameters<typeof toExerciseCatalogDto>[0]);

    expect("user_id" in exDto).toBe(false);
    expect("created_at" in exDto).toBe(false);
    expect("updated_at" in exDto).toBe(false);

    const recipeDto = toRecipeFavoriteDto({
      id: "r-1",
      title: "Skyr-Bowl",
      cuisine: "Deutsch",
      prep_minutes: 5,
      servings_base: 1,
      uses_thermomix: false,
      family_friendly: true,
      low_carb: false,
      is_favorite: true,
      est_kcal: 550,
      est_protein_g: 30,
      est_carbs_g: 50,
      est_fat_g: 15,
      ingredients_json: [],
      steps_md: "Mix",
      family_portion_tip: null,
      user_id: "should-not-leak",
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    } as Parameters<typeof toRecipeFavoriteDto>[0]);

    expect("user_id" in recipeDto).toBe(false);
    expect("created_at" in recipeDto).toBe(false);
    expect("updated_at" in recipeDto).toBe(false);
  });

  it("enforces sliding-window rate limits and resets after window expiry", () => {
    resetRateLimitStoreForTests();
    const r1 = checkRateLimit({ key: "webhook:1", limit: 2, windowMs: 1000, nowMs: 1000 });
    const r2 = checkRateLimit({ key: "webhook:1", limit: 2, windowMs: 1000, nowMs: 1200 });
    const r3 = checkRateLimit({ key: "webhook:1", limit: 2, windowMs: 1000, nowMs: 1300 });
    const r4 = checkRateLimit({ key: "webhook:1", limit: 2, windowMs: 1000, nowMs: 2100 });

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSec).toBe(1);
    expect(r4.allowed).toBe(true);
  });

  it("performs constant-time secret and SHA-256 hash comparisons", () => {
    expect(timingSafeSecretEqual("super-cron-secret", "super-cron-secret")).toBe(true);
    expect(timingSafeSecretEqual("super-cron-secret", "wrong")).toBe(false);
    expect(timingSafeSecretEqual("", "")).toBe(false);

    const token = "ml_webhook_test_token_12345";
    const hash = hashBearerTokenSha256(token);
    expect(timingSafeSha256HexEqual(token, hash)).toBe(true);
    expect(timingSafeSha256HexEqual("other-token", hash)).toBe(false);
    expect(timingSafeSha256HexEqual(token, "not-a-valid-hex-hash")).toBe(false);
  });
});
