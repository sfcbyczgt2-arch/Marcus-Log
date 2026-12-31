import { describe, expect, it } from "vitest";
import { computeEveningGap, getIsoWeekId } from "@/lib/kitchen/canteen";
import {
  formatShoppingListForGoogleKeep,
  groupShoppingItemsByAisle,
  mergeShoppingItems,
  scaleAmountText,
  scaleRecipeIngredients,
} from "@/lib/kitchen/shopping";
import {
  canteenTextInputSchema,
  googleKeepUrlSchema,
  shoppingItemSchema,
} from "@/lib/validation/schemas";

describe("Kitchen logic (scaling, Edeka sorting, Google Keep export, canteen gap)", () => {
  it("scales numeric and non-numeric ingredient amounts by portion mode", () => {
    expect(scaleAmountText("250 g", 2)).toBe("500 g");
    expect(scaleAmountText("1,5 EL", 2)).toBe("3 EL");
    expect(scaleAmountText("Salz & Pfeffer", 3)).toBe("3× Salz & Pfeffer");

    const scaled = scaleRecipeIngredients(
      [
        {
          name: "Lachsfilet",
          amount: "200 g",
          aisle: "2. Fleisch & Fisch (Frischetheke)",
        },
      ],
      "family_2_plus_2"
    );
    expect(scaled[0]?.amount).toBe("600 g");
  });

  it("merges duplicate ingredients and groups by Edeka Matkovic walking order", () => {
    const merged = mergeShoppingItems(
      [
        {
          id: "item_skyr",
          name: "Skyr natur",
          amount: "500 g",
          aisle: "3. Kühlung / Molki",
          checked: false,
        },
      ],
      [
        {
          name: "skyr natur",
          amount: "250 g",
          aisle: "3. Kühlung / Molki",
        },
        {
          name: "Brokkoli",
          amount: "1 Kopf",
          aisle: "1. Obst & Gemüse",
        },
      ]
    );

    expect(merged).toHaveLength(2);
    const skyr = merged.find((i) => i.name.toLowerCase() === "skyr natur");
    expect(skyr?.amount).toBe("500 g + 250 g");

    const grouped = groupShoppingItemsByAisle(merged);
    expect(grouped[0]?.aisle).toBe("1. Obst & Gemüse");
    expect(grouped[1]?.aisle).toBe("3. Kühlung / Molki");
  });

  it("formats unchecked items for Google Keep without bullet prefixes", () => {
    const text = formatShoppingListForGoogleKeep([
      {
        id: "1",
        name: "Skyr natur",
        amount: "500 g",
        aisle: "3. Kühlung / Molki",
        checked: false,
      },
      {
        id: "2",
        name: "Brokkoli",
        amount: "1 Kopf",
        aisle: "1. Obst & Gemüse",
        checked: false,
      },
      {
        id: "3",
        name: "Schon gekauft",
        amount: "1x",
        aisle: "6. Vorrat prüfen",
        checked: true,
      },
    ]);

    expect(text).toBe("Brokkoli (1 Kopf)\nSkyr natur (500 g)");
    expect(text).not.toContain("- ");
    expect(text).not.toContain("• ");
    expect(text).not.toContain("Schon gekauft");
  });

  it("computes ISO week ID and evening protein gap", () => {
    expect(getIsoWeekId(new Date("2026-12-30T12:00:00Z"))).toBe("2026-W53");

    const gap = computeEveningGap({
      dailyKcalTarget: 2200,
      dailyProteinTargetG: 165,
      loggedKcal: 600,
      loggedProteinG: 50,
      plannedDishKcal: 800,
      plannedDishProteinG: 60,
    });
    expect(gap.remainingKcal).toBe(800);
    expect(gap.remainingProteinG).toBe(55);
    expect(gap.suggestion.length).toBeGreaterThan(10);
  });

  it("rejects non-Keep URLs and unknown keys in strict kitchen schemas", () => {
    expect(googleKeepUrlSchema.safeParse("https://keep.google.com/#LIST/abc").success).toBe(true);
    expect(googleKeepUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
    expect(googleKeepUrlSchema.safeParse("https://evil.example/keep").success).toBe(false);

    expect(
      canteenTextInputSchema.safeParse({
        menu_text: "Hähnchenbrust mit Gemüse und Kartoffeln",
        extra_key: true,
      }).success
    ).toBe(false);

    expect(
      shoppingItemSchema.safeParse({
        id: "1",
        name: "Test",
        amount: "1x",
        aisle: "1. Obst & Gemüse",
        checked: false,
        injected: "boom",
      }).success
    ).toBe(false);
  });
});
