/**
 * Computes ISO week identifier in `YYYY-Www` format (e.g. `2026-W53`).
 */
export function getIsoWeekId(date: Date = new Date()): string {
  const utc = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export interface EveningGapResult {
  remainingKcal: number;
  remainingProteinG: number;
  suggestion: string;
}

/**
 * Calculates the remaining evening kcal buffer and protein gap after breakfast + canteen lunch
 * (SPEC.md §2.4 Kantinen-Berater).
 */
export function computeEveningGap(params: {
  dailyKcalTarget: number;
  dailyProteinTargetG: number;
  loggedKcal: number;
  loggedProteinG: number;
  plannedDishKcal?: number;
  plannedDishProteinG?: number;
}): EveningGapResult {
  const totalKcal =
    Math.max(0, params.loggedKcal) + Math.max(0, params.plannedDishKcal ?? 0);
  const totalProtein =
    Math.max(0, params.loggedProteinG) +
    Math.max(0, params.plannedDishProteinG ?? 0);

  const remainingKcal = Math.max(0, Math.round(params.dailyKcalTarget - totalKcal));
  const remainingProteinG = Math.max(
    0,
    Math.round(params.dailyProteinTargetG - totalProtein)
  );

  let suggestion: string;
  if (remainingProteinG <= 15) {
    suggestion =
      "Protein-Anker schon fast erreicht — abends lockeres Gemüse/Salat oder kleiner Snack.";
  } else if (remainingProteinG <= 40 && remainingKcal <= 550) {
    suggestion =
      "Kompakter Protein-Abschluss: Skyr-Schale mit Beeren oder Isoclear Whey.";
  } else if (remainingProteinG <= 55) {
    suggestion =
      "Ideal für Thunfisch-Rührei, Lachs-Pfanne oder Hüttenkäse-Bowl (~50 g P).";
  } else {
    suggestion =
      "Größere Protein-Lücke: abends bewusst auf Fisch/Geflügel + ggf. Skyr-Dessert setzen.";
  }

  return {
    remainingKcal,
    remainingProteinG,
    suggestion,
  };
}
