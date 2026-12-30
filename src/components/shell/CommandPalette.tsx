"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Command } from "cmdk";
import {
  Camera,
  CheckSquare,
  Monitor,
  Moon,
  Printer,
  Search,
  Settings,
  Sparkles,
  Sun,
  Utensils,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PRIMARY_NAV_ITEMS } from "@/components/shell/nav-items";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const { setTheme } = useTheme();

  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  function navigateTo(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0">
        <DialogTitle className="sr-only">
          Befehlspalette und Schnellnavigation
        </DialogTitle>
        <Command
          label="Befehlspalette"
          className="flex w-full flex-col bg-surface text-foreground"
        >
          <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Command.Input
              placeholder="Bereich oder Schnellaktion suchen …"
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <kbd className="hidden sm:inline-flex rounded-md border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[360px] overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
              Keine passende Aktion gefunden.
            </Command.Empty>

            <Command.Group
              heading="Bereiche"
              className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item
                    key={item.href}
                    value={`${item.label} ${item.description}`}
                    onSelect={() => navigateTo(item.href)}
                    className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
                  >
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    <div className="flex flex-col">
                      <span className="font-medium">{item.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {item.description}
                      </span>
                    </div>
                  </Command.Item>
                );
              })}
              <Command.Item
                value="Einstellungen Profil Nordstern Passkeys Übungskatalog"
                onSelect={() => navigateTo("/einstellungen")}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <Settings className="h-4 w-4 text-muted-foreground" />
                <div className="flex flex-col">
                  <span className="font-medium">Einstellungen &amp; Profil</span>
                  <span className="text-xs text-muted-foreground">
                    Nordstern, Übungskatalog, Passkeys &amp; Integrationen
                  </span>
                </div>
              </Command.Item>
            </Command.Group>

            <Command.Separator className="my-2 h-px bg-border" />

            <Command.Group
              heading="Kernaktionen"
              className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              <Command.Item
                value="Kantine heute prüfen Büro Menü"
                onSelect={() => navigateTo("/kueche?tab=kantine")}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <Utensils className="h-4 w-4 text-health" />
                <span>Kantine heute prüfen</span>
              </Command.Item>
              <Command.Item
                value="Ad-hoc-Rezept erstellen Kühlschrank Foto Thermomix"
                onSelect={() => navigateTo("/kueche?tab=adhoc")}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <Sparkles className="h-4 w-4 text-health" />
                <span>Ad-hoc-Rezept erstellen</span>
              </Command.Item>
              <Command.Item
                value="Wochenplan drucken DIN A4 PDF"
                onSelect={() => navigateTo("/plan")}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <Printer className="h-4 w-4 text-endurance" />
                <span>Wochenplan drucken (DIN A4)</span>
              </Command.Item>
              <Command.Item
                value="Quick-Log öffnen RPE Training heute"
                onSelect={() => navigateTo("/heute#quick-log")}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <CheckSquare className="h-4 w-4 text-strength" />
                <span>Quick-Log öffnen</span>
              </Command.Item>
              <Command.Item
                value="Einkaufsliste zu Google Notizen Edeka Matkovic"
                onSelect={() => navigateTo("/kueche?tab=favoriten")}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <Camera className="h-4 w-4 text-health" />
                <span>Einkaufsliste zu Google Notizen</span>
              </Command.Item>
            </Command.Group>

            <Command.Separator className="my-2 h-px bg-border" />

            <Command.Group
              heading="Darstellung"
              className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              <Command.Item
                value="Helles Theme Papier Weiß Light Mode"
                onSelect={() => {
                  setTheme("light");
                  onOpenChange(false);
                }}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <Sun className="h-4 w-4 text-muted-foreground" />
                <span>Light Mode (Warmes Papier-Weiß)</span>
              </Command.Item>
              <Command.Item
                value="Dunkles Theme Graphit Dark Mode"
                onSelect={() => {
                  setTheme("dark");
                  onOpenChange(false);
                }}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <Moon className="h-4 w-4 text-muted-foreground" />
                <span>Dark Mode (Tiefes Graphit)</span>
              </Command.Item>
              <Command.Item
                value="Systemstandard Theme automatisch"
                onSelect={() => {
                  setTheme("system");
                  onOpenChange(false);
                }}
                className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground aria-selected:bg-surface-muted"
              >
                <Monitor className="h-4 w-4 text-muted-foreground" />
                <span>Systemstandard</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
