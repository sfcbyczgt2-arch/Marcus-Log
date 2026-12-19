import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-tight transition-colors",
  {
    variants: {
      variant: {
        neutral:
          "border-border bg-surface-muted/70 text-muted-foreground",
        endurance:
          "border-endurance/25 bg-endurance/10 text-endurance",
        strength:
          "border-strength/25 bg-strength/10 text-strength",
        health:
          "border-health/25 bg-health/10 text-health",
        caution:
          "border-caution/25 bg-caution/10 text-caution",
        veto:
          "border-veto/25 bg-veto/10 text-veto",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
