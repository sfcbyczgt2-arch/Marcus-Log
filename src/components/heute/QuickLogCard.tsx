"use client";

import * as React from "react";
import { Check, CheckCircle2, Save, ShieldAlert } from "lucide-react";
import { saveQuickLogAction } from "@/app/(app)/heute/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface QuickLogCardProps {
  dateIso: string;
  compact?: boolean;
  initialCompleted: boolean;
  initialRpe: number | null;
  initialNotes: string | null;
  initialComplianceKcal: boolean;
  initialComplianceProtein: boolean;
  initialComplianceNoLeftovers: boolean;
}

export function QuickLogCard({
  dateIso,
  compact = false,
  initialCompleted,
  initialRpe,
  initialNotes,
  initialComplianceKcal,
  initialComplianceProtein,
  initialComplianceNoLeftovers,
}: QuickLogCardProps) {
  const [isPending, startTransition] = React.useTransition();
  const [completed, setCompleted] = React.useState(initialCompleted);
  const [rpe, setRpe] = React.useState<number>(initialRpe ?? 6);
  const [notes, setNotes] = React.useState(initialNotes ?? "");
  const [complianceKcal, setComplianceKcal] = React.useState(
    initialComplianceKcal
  );
  const [complianceProtein, setComplianceProtein] = React.useState(
    initialComplianceProtein
  );
  const [complianceNoLeftovers, setComplianceNoLeftovers] = React.useState(
    initialComplianceNoLeftovers
  );
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveQuickLogAction({
        date: dateIso,
        rpe,
        notes: notes.trim() ? notes.trim() : undefined,
        compliance_kcal: complianceKcal,
        compliance_protein: complianceProtein,
        compliance_no_leftovers: complianceNoLeftovers,
        completed,
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Quick-Log konnte nicht gespeichert werden.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: res.message ?? "Quick-Log gespeichert.",
      });
    });
  }

  return (
    <Card id="quick-log">
      <CardHeader className={compact ? "pb-3" : undefined}>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="h-4 w-4 text-health" />
            10-Sekunden-Quick-Log
          </CardTitle>
          <Badge variant={completed ? "health" : "neutral"}>
            {completed ? "Erledigt" : "Offen"}
          </Badge>
        </div>
        {!compact && (
          <CardDescription>
            RPE (1–10), kurze Notiz und 3 ruhige Tages-Haken.
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {feedback && (
            <div
              role={feedback.type === "error" ? "alert" : "status"}
              className={
                feedback.type === "error"
                  ? "flex items-center gap-2 rounded-xl border border-veto/30 bg-veto/10 px-3 py-2 text-xs text-veto"
                  : "flex items-center gap-2 rounded-xl border border-health/30 bg-health/10 px-3 py-2 text-xs text-health"
              }
            >
              {feedback.type === "error" ? (
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Check className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* RPE Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>RPE (Anstrengung 1–10)</Label>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {rpe} / 10
              </span>
            </div>
            <div className="grid grid-cols-10 gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setRpe(val)}
                  className={
                    rpe === val
                      ? "h-8 rounded-lg border border-foreground bg-foreground text-xs font-semibold text-background tabular-nums"
                      : "h-8 rounded-lg border border-border bg-background/70 text-xs font-medium text-muted-foreground hover:bg-surface-muted tabular-nums"
                  }
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          {/* Compliance Checkboxes */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={completed}
                onChange={(e) => setCompleted(e.target.checked)}
                className="h-4 w-4 accent-health"
              />
              <span>Training erledigt</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={complianceKcal}
                onChange={(e) => setComplianceKcal(e.target.checked)}
                className="h-4 w-4 accent-health"
              />
              <span>Kalorien im Ziel</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={complianceProtein}
                onChange={(e) => setComplianceProtein(e.target.checked)}
                className="h-4 w-4 accent-health"
              />
              <span>Protein erreicht</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={complianceNoLeftovers}
                onChange={(e) => setComplianceNoLeftovers(e.target.checked)}
                className="h-4 w-4 accent-health"
              />
              <span>Keine Kinderreste</span>
            </label>
          </div>

          {!compact && (
            <div className="space-y-1.5">
              <Label htmlFor="quick_log_notes">Kurze Notiz (optional)</Label>
              <Textarea
                id="quick_log_notes"
                rows={2}
                maxLength={500}
                placeholder="Beine frisch, Schlaf gut, Knie ruhig …"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={isPending}>
              <Save className="h-3.5 w-3.5" />
              {isPending ? "Speichert …" : "Speichern"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
