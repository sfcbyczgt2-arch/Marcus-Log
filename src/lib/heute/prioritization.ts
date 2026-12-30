export type HeutePhase = "morning" | "afternoon" | "evening";

export type HeuteSectionKey =
  | "nutrition_compass"
  | "team_funk"
  | "today_workout"
  | "bike_window"
  | "quick_log"
  | "quick_log_compact"
  | "recovery_and_tomorrow";

export interface HeutePrioritization {
  phase: HeutePhase;
  order: HeuteSectionKey[];
}

export function resolveHeutePhaseAndOrder(params: {
  berlinHour: number;
  workoutCompletedToday: boolean;
}): HeutePrioritization {
  const hour = ((Math.floor(params.berlinHour) % 24) + 24) % 24;

  if (params.workoutCompletedToday || hour >= 20 || hour < 5) {
    return {
      phase: "evening",
      order: [
        "quick_log",
        "recovery_and_tomorrow",
        "nutrition_compass",
        "team_funk",
      ],
    };
  }

  if (hour < 12) {
    return {
      phase: "morning",
      order: [
        "nutrition_compass",
        "team_funk",
        "today_workout",
        "bike_window",
      ],
    };
  }

  return {
    phase: "afternoon",
    order: [
      "today_workout",
      "bike_window",
      "nutrition_compass",
      "team_funk",
      "quick_log_compact",
    ],
  };
}
