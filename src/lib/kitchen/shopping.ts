import type {
  EdekaAisle,
  PortionMode,
  RecipeIngredient,
  ShoppingItem,
} from "@/lib/validation/schemas";
import { EDEKA_MATKOVIC_AISLES } from "@/lib/seed/marcus-seed-data";

export const PORTION_MODE_META: Record<
  PortionMode,
  { label: string; factor: number; description: string }
> = {
  single: {
    label: "1 Portion",
    factor: 1,
    description: "Nur für Marcus",
  },
  meal_prep_2: {
    label: "2 Portionen + Meal-Prep",
    factor: 2,
    description: "Heute + Morgen Büro/Home-Office",
  },
  family_2_plus_2: {
    label: "Familie 2+2",
    factor: 3,
    description: "2 Erwachsene + 2 Kinder",
  },
  guests_4: {
    label: "Gäste (4×)",
    factor: 4,
    description: "4 volle Portionen",
  },
};

export function scaleAmountText(amount: string, factor: number): string {
  if (factor === 1) return amount;
  const trimmed = amount.trim();
  const match = /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(trimmed);
  if (!match) {
    return `${factor}× ${trimmed}`;
  }
  const num = Number(match[1].replace(",", "."));
  if (!Number.isFinite(num) || num <= 0) {
    return `${factor}× ${trimmed}`;
  }
  const scaled = num * factor;
  const formatted = Number.isInteger(scaled)
    ? String(scaled)
    : scaled.toFixed(1).replace(".", ",");
  return match[2] ? `${formatted} ${match[2]}` : formatted;
}

export function scaleRecipeIngredients(
  ingredients: readonly RecipeIngredient[],
  portionMode: PortionMode
): RecipeIngredient[] {
  const factor = PORTION_MODE_META[portionMode].factor;
  return ingredients.map((ing) => ({
    ...ing,
    amount: scaleAmountText(ing.amount, factor),
  }));
}

export function normalizeIngredientKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.,;:!?()]/g, "");
}

function makeStableItemId(key: string): string {
  const safe = key.replace(/[^a-z0-9äöüß]+/gi, "_").slice(0, 48);
  return `item_${safe || "artikel"}`;
}

/**
 * Merges incoming ingredients into an existing shopping list, deduplicating by normalized name
 * and keeping checked state when un-checked items already exist.
 */
export function mergeShoppingItems(
  existing: readonly ShoppingItem[],
  additions: ReadonlyArray<{
    name: string;
    amount: string;
    aisle: EdekaAisle;
    source_label?: string;
  }>
): ShoppingItem[] {
  const result = existing.map((item) => ({ ...item }));
  const byKey = new Map<string, ShoppingItem>();

  for (const item of result) {
    byKey.set(normalizeIngredientKey(item.name), item);
  }

  for (const add of additions) {
    const key = normalizeIngredientKey(add.name);
    if (!key) continue;

    const current = byKey.get(key);
    if (current) {
      if (current.checked) {
        current.checked = false;
        current.amount = add.amount.trim().slice(0, 80);
      } else if (
        add.amount.trim() &&
        !current.amount.toLowerCase().includes(add.amount.trim().toLowerCase())
      ) {
        const combined = `${current.amount} + ${add.amount.trim()}`;
        current.amount = combined.slice(0, 80);
      }
      if (add.source_label && !current.source_label?.includes(add.source_label)) {
        const nextSource = current.source_label
          ? `${current.source_label}, ${add.source_label}`
          : add.source_label;
        current.source_label = nextSource.slice(0, 120);
      }
    } else {
      const baseId = makeStableItemId(key);
      let uniqueId = baseId;
      let counter = 2;
      while (result.some((r) => r.id === uniqueId)) {
        uniqueId = `${baseId}_${counter}`.slice(0, 80);
        counter += 1;
      }
      const next: ShoppingItem = {
        id: uniqueId,
        name: add.name.trim().slice(0, 120),
        amount: add.amount.trim().slice(0, 80) || "1x",
        aisle: add.aisle,
        checked: false,
        ...(add.source_label ? { source_label: add.source_label.slice(0, 120) } : {}),
      };
      result.push(next);
      byKey.set(key, next);
    }
  }

  return result;
}

/**
 * Groups shopping items following the configured supermarket aisle walking order
 * (default: Edeka Matkovic, Höfingen).
 */
export function groupShoppingItemsByAisle(
  items: readonly ShoppingItem[],
  aisleOrder: readonly string[] = EDEKA_MATKOVIC_AISLES
): Array<{ aisle: string; items: ShoppingItem[] }> {
  const groups = new Map<string, ShoppingItem[]>();

  for (const aisle of aisleOrder) {
    groups.set(aisle, []);
  }

  for (const item of items) {
    const list = groups.get(item.aisle) ?? [];
    list.push(item);
    groups.set(item.aisle, list);
  }

  return Array.from(groups.entries())
    .filter(([, list]) => list.length > 0)
    .map(([aisle, list]) => ({
      aisle,
      items: list.sort((a, b) => Number(a.checked) - Number(b.checked)),
    }));
}

/**
 * Formats unchecked items as clean newline-separated lines WITHOUT bullet markers,
 * so Google Keep automatically turns them into checkable checkboxes on paste (SPEC.md §2.4).
 */
export function formatShoppingListForGoogleKeep(
  items: readonly ShoppingItem[],
  aisleOrder: readonly string[] = EDEKA_MATKOVIC_AISLES
): string {
  const unchecked = items.filter((item) => !item.checked);
  if (unchecked.length === 0) return "";

  const grouped = groupShoppingItemsByAisle(unchecked, aisleOrder);
  const lines: string[] = [];

  for (const group of grouped) {
    for (const item of group.items) {
      const amount = item.amount.trim();
      lines.push(amount ? `${item.name} (${amount})` : item.name);
    }
  }

  return lines.join("\n");
}
