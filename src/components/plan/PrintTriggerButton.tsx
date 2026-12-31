"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintTriggerButton() {
  return (
    <Button type="button" size="sm" onClick={() => window.print()}>
      <Printer className="h-4 w-4" />
      Als DIN-A4 drucken / PDF speichern
    </Button>
  );
}
