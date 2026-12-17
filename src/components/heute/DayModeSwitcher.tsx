"use client";

import * as React from "react";
import { Building2, Home, Users } from "lucide-react";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { upsertDailyMode } from "@/app/(app)/heute/actions";
import type { DayMode } from "@/lib/validation/schemas";

const DAY_MODE_OPTIONS: SegmentedOption<DayMode>[] = [
  {
    value: "office",
    label: "Büro",
    icon: <Building2 className="h-3.5 w-3.5" />,
  },
  {
    value: "home_office",
    label: "Home-Office",
    icon: <Home className="h-3.5 w-3.5" />,
  },
  {
    value: "family_day",
    label: "Familientag",
    icon: <Users className="h-3.5 w-3.5" />,
  },
];

interface DayModeSwitcherProps {
  dateIso: string;
  initialMode: DayMode;
}

export function DayModeSwitcher({
  dateIso,
  initialMode,
}: DayModeSwitcherProps) {
  const [mode, setMode] = React.useState<DayMode>(initialMode);
  const [isPending, startTransition] = React.useTransition();
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  function handleChange(nextMode: DayMode) {
    if (nextMode === mode) return;
    const previous = mode;
    setMode(nextMode);
    setStatusMessage(null);

    startTransition(async () => {
      const res = await upsertDailyMode({ date: dateIso, day_mode: nextMode });
      if (!res.ok) {
        setMode(previous);
        setStatusMessage(res.error ?? "Fehler beim Speichern.");
      } else {
        setStatusMessage("Gespeichert");
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <SegmentedControl
        ariaLabel="Alltags-Tagesmodus"
        options={DAY_MODE_OPTIONS}
        value={mode}
        onChange={handleChange}
        disabled={isPending}
      />
      <div className="h-4 text-[11px] text-muted-foreground">
        {isPending ? (
          <span>Wird gespeichert …</span>
        ) : statusMessage ? (
          <span className="text-health">{statusMessage}</span>
        ) : (
          <span>
            {mode === "office" && "Kantine & Büro-Rhythmus aktiv"}
            {mode === "home_office" && "60-Min.-Fenster & Thermomix aktiv"}
            {mode === "family_day" && "Familien-Tellerteilung & 0 Kinderreste"}
          </span>
        )}
      </div>
    </div>
  );
}
