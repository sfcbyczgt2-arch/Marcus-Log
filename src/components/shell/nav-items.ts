import type { LucideIcon } from "lucide-react";
import {
  CalendarDays,
  Compass,
  MessageSquareHeart,
  Sun,
  TrendingUp,
  UtensilsCrossed,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  description: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  {
    href: "/heute",
    label: "Heute",
    mobileLabel: "Heute",
    description: "Tagesfokus, Alltag & Ernährungskompass",
    icon: Sun,
  },
  {
    href: "/plan",
    label: "Plan",
    mobileLabel: "Plan",
    description: "Wochenplan, Rennrad-Radar & DIN-A4-PDF",
    icon: CalendarDays,
  },
  {
    href: "/kueche",
    label: "Küche",
    mobileLabel: "Küche",
    description: "Ernährungsplan, Kantine, Rezepte & Einkauf",
    icon: UtensilsCrossed,
  },
  {
    href: "/review",
    label: "Review & Coach",
    mobileLabel: "Review",
    description: "Sonntags-Workflow, Papier-OCR & Gremium",
    icon: MessageSquareHeart,
  },
  {
    href: "/trends",
    label: "Trends",
    mobileLabel: "Trends",
    description: "Nordstern-Verlauf & Journal-Archiv",
    icon: TrendingUp,
  },
];

export const SETTINGS_NAV_ITEM = {
  href: "/einstellungen",
  label: "Einstellungen",
  description: "Nordstern, Übungskatalog, Passkeys & Integrationen",
  icon: Compass,
};
