"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

export function ThemeToggle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted) {
    return (
      <div
        className={cn(
          "h-8 rounded-xl border border-border bg-surface-muted/60",
          compact ? "w-8" : "w-24",
          className
        )}
      />
    );
  }

  if (compact) {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    return (
      <button
        type="button"
        onClick={() => setTheme(next)}
        aria-label={
          resolvedTheme === "dark"
            ? "Zu hellem Papier-Weiß wechseln"
            : "Zu tiefem Graphit wechseln"
        }
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20",
          className
        )}
      >
        {resolvedTheme === "dark" ? (
          <Sun className="h-4 w-4" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </button>
    );
  }

  const options = [
    { id: "light", label: "Hell", icon: Sun },
    { id: "dark", label: "Dunkel", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ] as const;

  return (
    <div
      role="group"
      aria-label="Farbschema wählen"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-xl border border-border bg-surface-muted/70 p-0.5",
        className
      )}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = (theme ?? "system") === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            aria-pressed={active}
            title={opt.label}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors",
              active
                ? "bg-surface text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
