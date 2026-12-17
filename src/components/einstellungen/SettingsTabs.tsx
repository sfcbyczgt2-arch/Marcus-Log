"use client";

import * as React from "react";
import { Compass, Dumbbell, PlugZap, Shield } from "lucide-react";
import type { Database } from "@/types/database";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NordsternSettingsForm } from "@/components/einstellungen/NordsternSettingsForm";
import { ExerciseCatalogView } from "@/components/einstellungen/ExerciseCatalogView";
import { SecurityPanel } from "@/components/einstellungen/SecurityPanel";
import { IntegrationsPanel } from "@/components/einstellungen/IntegrationsPanel";

type UserSettingsRow = Database["public"]["Tables"]["user_settings"]["Row"];
type ExerciseRow = Database["public"]["Tables"]["exercise_catalog"]["Row"];

interface SettingsTabsProps {
  settings: UserSettingsRow;
  exercises: ExerciseRow[];
  userEmail: string;
  monthlyAiCostEur: number;
  monthlyAiTokens: number;
}

export function SettingsTabs({
  settings,
  exercises,
  userEmail,
  monthlyAiCostEur,
  monthlyAiTokens,
}: SettingsTabsProps) {
  return (
    <Tabs defaultValue="nordstern">
      <TabsList className="w-full sm:w-auto">
        <TabsTrigger value="nordstern">
          <Compass className="h-3.5 w-3.5" />
          Nordstern &amp; Alltag
        </TabsTrigger>
        <TabsTrigger value="uebungen">
          <Dumbbell className="h-3.5 w-3.5" />
          Übungskatalog ({exercises.length})
        </TabsTrigger>
        <TabsTrigger value="sicherheit">
          <Shield className="h-3.5 w-3.5" />
          Sicherheit &amp; Passkeys
        </TabsTrigger>
        <TabsTrigger value="integrationen">
          <PlugZap className="h-3.5 w-3.5" />
          Integrationen &amp; KI
        </TabsTrigger>
      </TabsList>

      <TabsContent value="nordstern">
        <NordsternSettingsForm settings={settings} />
      </TabsContent>

      <TabsContent value="uebungen">
        <ExerciseCatalogView exercises={exercises} />
      </TabsContent>

      <TabsContent value="sicherheit">
        <SecurityPanel userEmail={userEmail} />
      </TabsContent>

      <TabsContent value="integrationen">
        <IntegrationsPanel
          googleKeepUrl={settings.google_keep_list_url}
          monthlyAiCostEur={monthlyAiCostEur}
          monthlyAiTokens={monthlyAiTokens}
        />
      </TabsContent>
    </Tabs>
  );
}
