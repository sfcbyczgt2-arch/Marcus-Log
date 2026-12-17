import { cn } from "@/lib/utils";

interface BrandMarkProps {
  compact?: boolean;
  className?: string;
}

export function BrandMark({ compact = false, className }: BrandMarkProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        aria-hidden="true"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface font-mono text-xs font-semibold tracking-tight text-foreground"
      >
        [M]
      </span>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight text-foreground">
            Marcus Log
          </span>
          <span className="mt-0.5 text-[11px] font-medium tracking-wide text-muted-foreground">
            JOURNAL &amp; SYSTEM
          </span>
        </div>
      )}
    </div>
  );
}
