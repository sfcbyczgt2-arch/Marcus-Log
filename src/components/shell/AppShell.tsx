"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Search, Settings } from "lucide-react";
import { cn, formatGermanNumber } from "@/lib/utils";
import { BrandMark } from "@/components/shell/BrandMark";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { PRIMARY_NAV_ITEMS } from "@/components/shell/nav-items";

export interface ShellNordsternSummary {
  displayName: string;
  baselineWeightKg: number | null;
  targetWeightKg: number;
  baselineFfmKg: number | null;
  minFfmKg: number;
  currentFtpW: number;
  targetFtpW: number;
}

interface AppShellProps {
  nordstern: ShellNordsternSummary;
  userEmail: string;
  children: React.ReactNode;
}

export function AppShell({ nordstern, userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  const [commandOpen, setCommandOpen] = React.useState(false);

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col md:flex-row">
      {/* iPad Navigation Rail (768px - 1279px) */}
      <aside
        aria-label="Tablet-Navigation"
        className="no-print hidden md:flex xl:hidden w-[80px] shrink-0 flex-col items-center justify-between border-r border-border bg-surface/80 py-5 sticky top-0 h-dvh"
      >
        <div className="flex flex-col items-center gap-5 w-full px-2">
          <Link href="/heute" aria-label="Marcus Log Startseite">
            <BrandMark compact />
          </Link>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Befehlspalette öffnen (Strg/Cmd + K)"
            title="Schnellsuche (Strg/Cmd + K)"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <Search className="h-4 w-4" />
          </button>

          <nav className="flex flex-col items-center gap-1.5 w-full">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={cn(
                    "flex w-full flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[10px] font-medium transition-colors",
                    isActive
                      ? "bg-surface-muted text-foreground"
                      : "text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.mobileLabel}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <ThemeToggle compact />
          <Link
            href="/einstellungen"
            title="Einstellungen"
            aria-label="Einstellungen"
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-transparent transition-colors",
              pathname.startsWith("/einstellungen")
                ? "border-border bg-surface-muted text-foreground"
                : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            )}
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </aside>

      {/* PC-Desktop Sidebar (>= 1280px, 240px width) */}
      <aside
        aria-label="Hauptnavigation"
        className="no-print hidden xl:flex w-[240px] shrink-0 flex-col justify-between border-r border-border bg-surface/75 px-4 py-5 sticky top-0 h-dvh"
      >
        <div className="space-y-5">
          <Link href="/heute" className="block px-1">
            <BrandMark />
          </Link>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-border bg-surface px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              Suchen …
            </span>
            <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px]">
              ⌘K
            </kbd>
          </button>

          {/* Compact Nordstern Kurzstatus */}
          <Link
            href="/trends"
            className="block rounded-2xl border border-border bg-background/80 p-3.5 transition-colors hover:bg-surface"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Nordstern
              </span>
              <span className="text-[11px] font-medium text-health">Ruhig</span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-y-2 gap-x-2 text-xs tabular-nums">
              <div>
                <div className="text-[10px] text-muted-foreground">Gewicht</div>
                <div className="font-semibold">
                  → {formatGermanNumber(nordstern.targetWeightKg, 1)} kg
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted-foreground">FFM-Schutz</div>
                <div className="font-semibold text-health">
                  &gt; {formatGermanNumber(nordstern.minFfmKg, 1)} kg
                </div>
              </div>
              <div className="col-span-2 flex items-center justify-between border-t border-border/70 pt-2">
                <span className="text-[10px] text-muted-foreground">FTP-Pfad</span>
                <span className="font-semibold text-endurance">
                  {nordstern.currentFtpW} W → {nordstern.targetFtpW} W
                </span>
              </div>
            </div>
          </Link>

          <nav className="space-y-1">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-surface-muted text-foreground"
                      : "text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <Link
            href="/einstellungen"
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              pathname.startsWith("/einstellungen")
                ? "bg-surface-muted text-foreground"
                : "text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground"
            )}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Einstellungen</span>
          </Link>

          <div className="flex items-center justify-between px-1">
            <ThemeToggle />
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                title={`Abmelden (${userEmail})`}
                aria-label="Abmelden"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* iPhone Compact Top Header (< 768px) */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur-md pt-safe md:hidden">
          <Link href="/heute" aria-label="Marcus Log">
            <BrandMark compact />
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Schnellsuche"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground"
            >
              <Search className="h-4 w-4" />
            </button>
            <ThemeToggle compact />
            <Link
              href="/einstellungen"
              aria-label="Einstellungen"
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface",
                pathname.startsWith("/einstellungen")
                  ? "text-foreground bg-surface-muted"
                  : "text-muted-foreground"
              )}
            >
              <Settings className="h-4 w-4" />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8 pb-24 md:pb-10">
          {children}
        </main>
      </div>

      {/* iPhone Fixed 5-Tab Bottom Bar (< 768px) */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid grid-cols-5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition-colors",
                  isActive
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                    isActive ? "bg-surface-muted" : ""
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}
