"use client";

import * as React from "react";
import { Compass, Dumbbell, PlugZap, Shield } from "lucide-react";
import type {
  ExerciseCatalogDto,
  IntegrationStatusDto,
  UserSettingsFormDto,
} from "@/lib/dto";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NordsternSettingsForm } from "@/components/einstellungen/NordsternSettingsForm";
import { ExerciseCatalogView } from "@/components/einstellungen/ExerciseCatalogView";
import { SecurityPanel } from "@/components/einstellungen/SecurityPanel";
import { IntegrationsPanel } from "@/components/einstellungen/IntegrationsPanel";

interface SettingsTabsProps {
  settings: UserSettingsFormDto;
  exercises: ExerciseCatalogDto[];
  userEmail: string;
  monthlyAiCostEur: number;
  monthlyAiTokens: number;
  integrations: IntegrationStatusDto[];
  googleOauthConfigured: boolean;
  appBaseUrl: string;
  defaultTab?: "nordstern" | "uebungen" | "sicherheit" | "integrationen";
  calConnected?: boolean;
  calError?: string | null;
}

export function SettingsTabs({
  settings,
  exercises,
  userEmail,
  monthlyAiCostEur,
  monthlyAiTokens,
  integrations,
  googleOauthConfigured,
  appBaseUrl,
  defaultTab = "nordstern",
  calConnected,
  calError,
}: SettingsTabsProps) {
  return (
    <Tabs defaultValue={defaultTab}>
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
          integrations={integrations}
          googleOauthConfigured={googleOauthConfigured}
          appBaseUrl={appBaseUrl}
          calConnected={calConnected}
          calError={calError}
        />
      </TabsContent>
    </Tabs>
  );
}
