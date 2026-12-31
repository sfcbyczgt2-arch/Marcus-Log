"use client";

import * as React from "react";
import {
  Check,
  ClipboardCopy,
  ExternalLink,
  Plus,
  Share2,
  ShoppingBasket,
  Trash2,
} from "lucide-react";
import {
  addCustomShoppingItemAction,
  clearCheckedShoppingItemsAction,
  markShoppingListExportedToKeepAction,
  toggleShoppingItemAction,
} from "@/app/(app)/kueche/actions";
import {
  formatShoppingListForGoogleKeep,
  groupShoppingItemsByAisle,
} from "@/lib/kitchen/shopping";
import { EDEKA_MATKOVIC_AISLES } from "@/lib/seed/marcus-seed-data";
import type { EdekaAisle, ShoppingItem } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface ShoppingListCardProps {
  listId: string | null;
  items: ShoppingItem[];
  onItemsChange: (listId: string | null, nextItems: ShoppingItem[]) => void;
  supermarketName: string;
  aisles: string[];
  googleKeepListUrl: string | null;
  lastExportedAt: string | null;
}

function getSafeGoogleKeepUrl(raw: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "https:" && parsed.hostname === "keep.google.com") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function ShoppingListCard({
  listId,
  items,
  onItemsChange,
  supermarketName,
  aisles,
  googleKeepListUrl,
  lastExportedAt,
}: ShoppingListCardProps) {
  const [name, setName] = React.useState("");
  const [amount, setAmount] = React.useState("1x");
  const [aisle, setAisle] = React.useState<EdekaAisle>(
    EDEKA_MATKOVIC_AISLES[0]
  );
  const [pending, setPending] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [exportedLabel, setExportedLabel] = React.useState<string | null>(
    lastExportedAt
  );

  const grouped = React.useMemo(
    () => groupShoppingItemsByAisle(items, aisles),
    [items, aisles]
  );
  const uncheckedCount = React.useMemo(
    () => items.filter((i) => !i.checked).length,
    [items]
  );
  const checkedCount = items.length - uncheckedCount;
  const safeKeepUrl = React.useMemo(
    () => getSafeGoogleKeepUrl(googleKeepListUrl),
    [googleKeepListUrl]
  );

  async function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setPending(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await addCustomShoppingItemAction({
        name: name.trim(),
        amount: amount.trim() || "1x",
        aisle,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onItemsChange(res.data.list_id, res.data.items);
      setName("");
      setAmount("1x");
    } finally {
      setPending(false);
    }
  }

  async function handleToggle(item: ShoppingItem) {
    if (!listId) return;
    setError(null);
    const nextChecked = !item.checked;
    onItemsChange(
      listId,
      items.map((i) =>
        i.id === item.id ? { ...i, checked: nextChecked } : i
      )
    );
    const res = await toggleShoppingItemAction({
      list_id: listId,
      item_id: item.id,
      checked: nextChecked,
    });
    if (!res.ok) {
      onItemsChange(listId, items);
      setError(res.error);
      return;
    }
    onItemsChange(listId, res.data.items);
  }

  async function handleClearChecked() {
    if (!listId || checkedCount === 0) return;
    setPending(true);
    setError(null);
    try {
      const res = await clearCheckedShoppingItemsAction({ list_id: listId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onItemsChange(listId, res.data.items);
    } finally {
      setPending(false);
    }
  }

  async function handleCopyAndOpenKeep() {
    const text = formatShoppingListForGoogleKeep(items, aisles);
    if (!text) {
      setError("Keine offenen Artikel zum Exportieren vorhanden.");
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(
        safeKeepUrl
          ? "Liste kopiert (ohne Aufzählungszeichen für Checkboxen) & Google Notizen geöffnet."
          : "Liste kopiert (ohne Aufzählungszeichen für Google-Notizen-Checkboxen)."
      );
      if (listId) {
        const res = await markShoppingListExportedToKeepAction({
          list_id: listId,
        });
        if (res.ok) setExportedLabel(res.data.exported_at);
      }
      if (safeKeepUrl) {
        window.open(safeKeepUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setError(
        "Zwischenablage nicht erreichbar. Bitte Berechtigung prüfen."
      );
    }
  }

  async function handleNativeShare() {
    const text = formatShoppingListForGoogleKeep(items, aisles);
    if (!text) {
      setError("Keine offenen Artikel zum Teilen vorhanden.");
      return;
    }
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Einkaufsliste (${supermarketName})`,
          text,
        });
        if (listId) {
          const res = await markShoppingListExportedToKeepAction({
            list_id: listId,
          });
          if (res.ok) setExportedLabel(res.data.exported_at);
        }
        setFeedback("Einkaufsliste per Share-Sheet geteilt.");
        return;
      } catch {
        // User cancelled share sheet
        return;
      }
    }
    await handleCopyAndOpenKeep();
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShoppingBasket className="h-4 w-4 text-health" />
            Einkaufsliste ({supermarketName})
          </CardTitle>
          <Badge variant={uncheckedCount > 0 ? "health" : "neutral"}>
            {uncheckedCount} offen
          </Badge>
        </div>
        <CardDescription className="text-xs">
          Automatisch sortiert nach Abteilungsreihenfolge. Transfer zu Google
          Notizen als saubere Zeilen ohne Aufzählungszeichen.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <form onSubmit={handleAddCustom} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Artikel hinzufügen (z. B. Skyr natur)"
            className="sm:col-span-5"
            maxLength={120}
          />
          <Input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Menge"
            className="sm:col-span-2"
            maxLength={60}
          />
          <select
            value={aisle}
            onChange={(e) => setAisle(e.target.value as EdekaAisle)}
            className="h-10 rounded-xl border border-border bg-background px-2.5 text-xs text-foreground sm:col-span-3"
          >
            {EDEKA_MATKOVIC_AISLES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <Button
            type="submit"
            disabled={pending || !name.trim()}
            size="sm"
            className="h-10 sm:col-span-2"
          >
            <Plus className="h-4 w-4" />
            Plus
          </Button>
        </form>

        {grouped.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
            Deine Einkaufsliste ist leer. Füge links ein Rezept per Button hinzu
            oder ergänze oben einen Artikel.
          </div>
        ) : (
          <div className="space-y-3">
            {grouped.map((group) => (
              <div
                key={group.aisle}
                className="rounded-xl border border-border bg-background/60 p-3"
              >
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.aisle}
                </p>
                <ul className="space-y-1.5">
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleToggle(item)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-muted/60"
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                              item.checked
                                ? "border-health bg-health text-background"
                                : "border-border bg-surface"
                            )}
                          >
                            {item.checked && <Check className="h-3 w-3" />}
                          </span>
                          <span
                            className={cn(
                              "font-medium",
                              item.checked &&
                                "text-muted-foreground line-through"
                            )}
                          >
                            {item.name}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                          {item.amount}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            disabled={uncheckedCount === 0}
            onClick={handleCopyAndOpenKeep}
          >
            <ClipboardCopy className="h-3.5 w-3.5" />
            {safeKeepUrl
              ? "Für Google Notizen kopieren & öffnen"
              : "Für Google Notizen kopieren"}
            {safeKeepUrl && <ExternalLink className="h-3 w-3 opacity-80" />}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={uncheckedCount === 0}
            onClick={handleNativeShare}
          >
            <Share2 className="h-3.5 w-3.5" />
            Mobil teilen
          </Button>
          {checkedCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={handleClearChecked}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Abgehakte ({checkedCount}) löschen
            </Button>
          )}
        </div>

        {exportedLabel && (
          <p className="text-[11px] text-muted-foreground">
            Zuletzt exportiert:{" "}
            {new Date(exportedLabel).toLocaleString("de-DE", {
              dateStyle: "short",
              timeStyle: "short",
            })}
          </p>
        )}
        {feedback && (
          <p className="rounded-lg border border-health/40 bg-health/10 px-3 py-2 text-xs text-foreground">
            {feedback}
          </p>
        )}
        {error && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
