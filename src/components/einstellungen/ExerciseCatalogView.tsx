import type { Database } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type ExerciseRow = Database["public"]["Tables"]["exercise_catalog"]["Row"];

const CATEGORY_META: {
  key: string;
  title: string;
  subtitle: string;
  variant: "strength" | "endurance" | "health" | "neutral";
}[] = [
  {
    key: "strength_a",
    title: "GK Kraft A (45 Min.)",
    subtitle: "4 Sätze · 120s Pause Klimmzüge, 90s sonst · 3s Exzentrik",
    variant: "strength",
  },
  {
    key: "strength_b",
    title: "GK Kraft B (45 Min.)",
    subtitle: "Klimmzüge zwingend Position 1 vor Deadlifts · 3s Exzentrik",
    variant: "strength",
  },
  {
    key: "core_finisher",
    title: "Core- & Antagonisten-Finisher (8–12 Min.)",
    subtitle: "2–3 Runden nach Rad-Einheiten · 45s Belastung / 15s Wechsel",
    variant: "endurance",
  },
  {
    key: "cooldown",
    title: "Pflicht-Cool-Down (5 Min.)",
    subtitle: "Hüftbeuger, hintere Kette, Brustöffnung & Bauchatmung (4s/8s)",
    variant: "health",
  },
  {
    key: "alternative",
    title: "Erweiterter Block-Katalog & Modi",
    subtitle: "Leiter (1-2-3-4-3-2-1), 45/15, Stufenleiter (1–5), AMRAP, Tabata",
    variant: "neutral",
  },
];

export function ExerciseCatalogView({
  exercises,
}: {
  exercises: ExerciseRow[];
}) {
  return (
    <div className="space-y-5">
      {CATEGORY_META.map((cat) => {
        const items = exercises
          .filter((e) => e.category === cat.key)
          .sort((a, b) => a.order_index - b.order_index);

        return (
          <Card key={cat.key}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{cat.title}</CardTitle>
                <Badge variant={cat.variant}>{items.length} Übungen</Badge>
              </div>
              <CardDescription>{cat.subtitle}</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {items.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-xl border border-border bg-background/60 p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm">
                      {ex.order_index}. {ex.name}
                    </div>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                      {ex.default_sets ? `${ex.default_sets}×` : ""}
                      {ex.default_reps_or_duration}
                      {ex.rest_seconds ? ` · ${ex.rest_seconds}s` : ""}
                    </span>
                  </div>
                  {ex.current_load_or_level && (
                    <p className="text-xs text-muted-foreground">
                      <strong className="text-foreground">Stand:</strong>{" "}
                      {ex.current_load_or_level}
                    </p>
                  )}
                  {ex.target_progression && (
                    <p className="text-xs text-strength">
                      <strong>Ziel:</strong> {ex.target_progression}
                    </p>
                  )}
                  {ex.technique_cues && (
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {ex.technique_cues}
                    </p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
