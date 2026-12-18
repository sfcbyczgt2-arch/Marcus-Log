import { describe, expect, it } from "vitest";
import {
  dailyContextInputSchema,
  googleKeepUrlSchema,
  userSettingsUpdateSchema,
} from "@/lib/validation/schemas";
import { EDEKA_MATKOVIC_AISLES } from "@/lib/seed/marcus-seed-data";

describe("Zod validation schemas", () => {
  it("validates daily_context payloads", () => {
    expect(
      dailyContextInputSchema.safeParse({
        date: "2026-12-17",
        day_mode: "home_office",
      }).success
    ).toBe(true);

    expect(
      dailyContextInputSchema.safeParse({
        date: "17.12.2026",
        day_mode: "office",
      }).success
    ).toBe(false);

    expect(
      dailyContextInputSchema.safeParse({
        date: "2026-12-17",
        day_mode: "vacation",
      }).success
    ).toBe(false);
  });

  it("validates Google Keep list URLs safely", () => {
    expect(googleKeepUrlSchema.safeParse("").success).toBe(true);
    expect(
      googleKeepUrlSchema.safeParse("https://keep.google.com/#LIST/abc123")
        .success
    ).toBe(true);
    expect(
      googleKeepUrlSchema.safeParse("http://keep.google.com/#LIST/abc123")
        .success
    ).toBe(false);
    expect(
      googleKeepUrlSchema.safeParse("https://evil.example.com/phish").success
    ).toBe(false);
  });

  it("validates complete user_settings updates and rejects invalid bounds", () => {
    const valid = {
      display_name: "Marcus",
      timezone: "Europe/Berlin",
      target_weight_kg: 78.5,
      min_ffm_kg: 66.5,
      target_kfa_pct: 14.0,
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
      google_keep_list_url: "https://keep.google.com/#LIST/123",
      supermarket_name: "Edeka Matkovic, Höfingen",
      supermarket_aisle_order_json: [...EDEKA_MATKOVIC_AISLES],
      location_label: "Leonberg, Deutschland",
      location_lat: 48.798,
      location_lon: 9.013,
      min_ride_hours: 2,
      outdoor_score_threshold: 70,
      sleep_guard_start: "20:00",
      sleep_guard_end: "06:00",
      medical_orthopedic_notes: "3s Exzentrik",
      equipment_notes: "Kurzhanteln",
      theme_preference: "system",
    };

    expect(userSettingsUpdateSchema.safeParse(valid).success).toBe(true);

    // Min > Max kcal should fail
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        kcal_rest_min: 2300,
        kcal_rest_max: 2100,
      }).success
    ).toBe(false);

    // Score > 100 should fail
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        outdoor_score_threshold: 120,
      }).success
    ).toBe(false);

    // Unknown / injected fields must be rejected (.strict())
    expect(
      dailyContextInputSchema.safeParse({
        date: "2026-12-18",
        day_mode: "office",
        user_id: "spoofed",
      }).success
    ).toBe(false);

    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        user_id: "spoofed",
        isAdmin: true,
      }).success
    ).toBe(false);

    // Type confusion / loose coercion traps must fail
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        outdoor_score_threshold: null,
      }).success
    ).toBe(false);
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        location_lat: false,
      }).success
    ).toBe(false);
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        location_lon: "",
      }).success
    ).toBe(false);
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        target_weight_kg: Number.NaN,
      }).success
    ).toBe(false);

    // Oversized payloads must fail
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        display_name: "x".repeat(61),
      }).success
    ).toBe(false);
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        medical_orthopedic_notes: "x".repeat(2001),
      }).success
    ).toBe(false);
    expect(
      userSettingsUpdateSchema.safeParse({
        ...valid,
        supermarket_aisle_order_json: Array.from(
          { length: 13 },
          (_, i) => `Abteilung ${i + 1}`
        ),
      }).success
    ).toBe(false);
  });
});
