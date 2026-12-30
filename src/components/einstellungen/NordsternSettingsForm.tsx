"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Check, LocateFixed, Save, ShieldAlert } from "lucide-react";
import type { UserSettingsFormDto } from "@/lib/dto";
import type { ThemePreference } from "@/lib/validation/schemas";
import { updateUserSettingsAction } from "@/app/(app)/einstellungen/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EDEKA_MATKOVIC_AISLES } from "@/lib/seed/marcus-seed-data";

export function NordsternSettingsForm({
  settings,
}: {
  settings: UserSettingsFormDto;
}) {
  const { setTheme } = useTheme();
  const [isPending, startTransition] = React.useTransition();
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const defaultAisles = Array.isArray(settings.supermarket_aisle_order_json)
    ? (settings.supermarket_aisle_order_json as string[])
    : [...EDEKA_MATKOVIC_AISLES];

  const [displayName, setDisplayName] = React.useState(settings.display_name);
  const [timezone, setTimezone] = React.useState(settings.timezone);
  const [targetWeight, setTargetWeight] = React.useState(
    String(settings.target_weight_kg)
  );
  const [minFfm, setMinFfm] = React.useState(String(settings.min_ffm_kg));
  const [targetKfa, setTargetKfa] = React.useState(
    String(settings.target_kfa_pct)
  );
  const [currentFtp, setCurrentFtp] = React.useState(
    String(settings.current_ftp_w)
  );
  const [targetFtp, setTargetFtp] = React.useState(
    String(settings.target_ftp_w)
  );

  const [kcalRestMin, setKcalRestMin] = React.useState(
    String(settings.kcal_rest_min)
  );
  const [kcalRestMax, setKcalRestMax] = React.useState(
    String(settings.kcal_rest_max)
  );
  const [kcalStrictFloor, setKcalStrictFloor] = React.useState(
    String(settings.kcal_strict_floor)
  );
  const [kcalStrengthMin, setKcalStrengthMin] = React.useState(
    String(settings.kcal_strength_min)
  );
  const [kcalStrengthMax, setKcalStrengthMax] = React.useState(
    String(settings.kcal_strength_max)
  );
  const [kcalBikeMin, setKcalBikeMin] = React.useState(
    String(settings.kcal_bike_min)
  );
  const [kcalBikeMax, setKcalBikeMax] = React.useState(
    String(settings.kcal_bike_max)
  );
  const [proteinMin, setProteinMin] = React.useState(
    String(settings.protein_target_min_g)
  );
  const [proteinMax, setProteinMax] = React.useState(
    String(settings.protein_target_max_g)
  );
  const [proteinFloor, setProteinFloor] = React.useState(
    String(settings.protein_floor_g)
  );

  const [googleKeepUrl, setGoogleKeepUrl] = React.useState(
    settings.google_keep_list_url ?? ""
  );
  const [supermarketName, setSupermarketName] = React.useState(
    settings.supermarket_name
  );
  const [aislesText, setAislesText] = React.useState(defaultAisles.join("\n"));

  const [locationLabel, setLocationLabel] = React.useState(
    settings.location_label
  );
  const [locationLat, setLocationLat] = React.useState(
    String(settings.location_lat)
  );
  const [locationLon, setLocationLon] = React.useState(
    String(settings.location_lon)
  );
  const [minRideHours, setMinRideHours] = React.useState(
    String(settings.min_ride_hours)
  );
  const [outdoorThreshold, setOutdoorThreshold] = React.useState(
    String(settings.outdoor_score_threshold)
  );
  const [sleepStart, setSleepStart] = React.useState(
    settings.sleep_guard_start
  );
  const [sleepEnd, setSleepEnd] = React.useState(settings.sleep_guard_end);

  const [medicalNotes, setMedicalNotes] = React.useState(
    settings.medical_orthopedic_notes ?? ""
  );
  const [equipmentNotes, setEquipmentNotes] = React.useState(
    settings.equipment_notes ?? ""
  );
  const [themePref, setThemePref] = React.useState<ThemePreference>(
    (settings.theme_preference as ThemePreference) || "system"
  );
  const [isLocating, setIsLocating] = React.useState(false);

  function handleUseGpsLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback({
        type: "error",
        text: "Standortermittlung wird von diesem Browser nicht unterstützt.",
      });
      return;
    }
    setIsLocating(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocationLat(position.coords.latitude.toFixed(3));
        setLocationLon(position.coords.longitude.toFixed(3));
        setIsLocating(false);
        setFeedback({
          type: "success",
          text: "GPS-Koordinaten übernommen. Bitte noch speichern.",
        });
      },
      () => {
        setIsLocating(false);
        setFeedback({
          type: "error",
          text: "GPS-Standort konnte nicht abgerufen werden (Berechtigung prüfen).",
        });
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const parsedAisles = aislesText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    startTransition(async () => {
      const res = await updateUserSettingsAction({
        display_name: displayName,
        timezone,
        target_weight_kg: Number(targetWeight),
        min_ffm_kg: Number(minFfm),
        target_kfa_pct: Number(targetKfa),
        current_ftp_w: Number(currentFtp),
        target_ftp_w: Number(targetFtp),
        kcal_rest_min: Number(kcalRestMin),
        kcal_rest_max: Number(kcalRestMax),
        kcal_strict_floor: Number(kcalStrictFloor),
        kcal_strength_min: Number(kcalStrengthMin),
        kcal_strength_max: Number(kcalStrengthMax),
        kcal_bike_min: Number(kcalBikeMin),
        kcal_bike_max: Number(kcalBikeMax),
        protein_target_min_g: Number(proteinMin),
        protein_target_max_g: Number(proteinMax),
        protein_floor_g: Number(proteinFloor),
        google_keep_list_url: googleKeepUrl,
        supermarket_name: supermarketName,
        supermarket_aisle_order_json:
          parsedAisles.length > 0 ? parsedAisles : [...EDEKA_MATKOVIC_AISLES],
        location_label: locationLabel,
        location_lat: Number(locationLat),
        location_lon: Number(locationLon),
        min_ride_hours: Number(minRideHours),
        outdoor_score_threshold: Number(outdoorThreshold),
        sleep_guard_start: sleepStart,
        sleep_guard_end: sleepEnd,
        medical_orthopedic_notes: medicalNotes,
        equipment_notes: equipmentNotes,
        theme_preference: themePref,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Änderungen konnten nicht gespeichert werden.",
        });
        return;
      }

      setTheme(themePref);
      setFeedback({
        type: "success",
        text: "Einstellungen in Supabase gespeichert.",
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-center gap-2 rounded-xl border border-veto/30 bg-veto/10 p-3.5 text-sm text-veto"
              : "flex items-center gap-2 rounded-xl border border-health/30 bg-health/10 p-3.5 text-sm text-health"
          }
        >
          {feedback.type === "error" ? (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          ) : (
            <Check className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Nordstern & Profil */}
        <Card>
          <CardHeader>
            <CardTitle>Profil &amp; Langfristiger Nordstern</CardTitle>
            <CardDescription>
              Ruhige Richtungsanker für Gewicht, Muskelschutz und FTP.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="display_name">Anzeigename</Label>
              <Input
                id="display_name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="timezone">Zeitzone</Label>
              <Input
                id="timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="target_weight_kg">Etappenziel Gewicht (kg)</Label>
              <Input
                id="target_weight_kg"
                type="number"
                step="0.1"
                value={targetWeight}
                onChange={(e) => setTargetWeight(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="min_ffm_kg">FFM-Schutzgrenze (kg)</Label>
              <Input
                id="min_ffm_kg"
                type="number"
                step="0.1"
                value={minFfm}
                onChange={(e) => setMinFfm(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="target_kfa_pct">Ziel-KFA (%)</Label>
              <Input
                id="target_kfa_pct"
                type="number"
                step="0.1"
                value={targetKfa}
                onChange={(e) => setTargetKfa(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="current_ftp_w">FTP aktuell (W)</Label>
                <Input
                  id="current_ftp_w"
                  type="number"
                  value={currentFtp}
                  onChange={(e) => setCurrentFtp(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="target_ftp_w">FTP Ziel (W)</Label>
                <Input
                  id="target_ftp_w"
                  type="number"
                  value={targetFtp}
                  onChange={(e) => setTargetFtp(e.target.value)}
                  required
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Standort & Outdoor-Engine */}
        <Card>
          <CardHeader>
            <CardTitle>Standort, Rennrad &amp; Schlafschutz</CardTitle>
            <CardDescription>
              Parameter für Open-Meteo, TomTom Traffic &amp; 20:00-Uhr-Schutz.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="location_label">Standort-Bezeichnung</Label>
              <Input
                id="location_label"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="location_lat">Breitengrad (Lat)</Label>
              <Input
                id="location_lat"
                type="number"
                step="0.001"
                value={locationLat}
                onChange={(e) => setLocationLat(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="location_lon">Längengrad (Lon)</Label>
              <Input
                id="location_lon"
                type="number"
                step="0.001"
                value={locationLon}
                onChange={(e) => setLocationLon(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleUseGpsLocation}
                disabled={isLocating}
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {isLocating ? "Ermittelt …" : "GPS-Standort übernehmen"}
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="min_ride_hours">Min. Zeitfenster (Std.)</Label>
              <Input
                id="min_ride_hours"
                type="number"
                step="0.5"
                value={minRideHours}
                onChange={(e) => setMinRideHours(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="outdoor_score_threshold">
                Outdoor-Schwelle (0–100)
              </Label>
              <Input
                id="outdoor_score_threshold"
                type="number"
                value={outdoorThreshold}
                onChange={(e) => setOutdoorThreshold(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sleep_guard_start">Schlafschutz ab</Label>
              <Input
                id="sleep_guard_start"
                value={sleepStart}
                onChange={(e) => setSleepStart(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sleep_guard_end">Schlafschutz bis</Label>
              <Input
                id="sleep_guard_end"
                value={sleepEnd}
                onChange={(e) => setSleepEnd(e.target.value)}
                required
              />
            </div>
          </CardContent>
        </Card>

        {/* Kalorien & Protein */}
        <Card>
          <CardHeader>
            <CardTitle>Kalorienbudgets &amp; Protein-Anker</CardTitle>
            <CardDescription>
              Recomposition ohne Extrem-Diät (inkl. strenger Untergrenze).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="kcal_rest_min">Ruhetag Min</Label>
              <Input
                id="kcal_rest_min"
                type="number"
                value={kcalRestMin}
                onChange={(e) => setKcalRestMin(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kcal_rest_max">Ruhetag Max</Label>
              <Input
                id="kcal_rest_max"
                type="number"
                value={kcalRestMax}
                onChange={(e) => setKcalRestMax(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kcal_strict_floor">Defizit-Floor</Label>
              <Input
                id="kcal_strict_floor"
                type="number"
                value={kcalStrictFloor}
                onChange={(e) => setKcalStrictFloor(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kcal_strength_min">Krafttag Min</Label>
              <Input
                id="kcal_strength_min"
                type="number"
                value={kcalStrengthMin}
                onChange={(e) => setKcalStrengthMin(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kcal_strength_max">Krafttag Max</Label>
              <Input
                id="kcal_strength_max"
                type="number"
                value={kcalStrengthMax}
                onChange={(e) => setKcalStrengthMax(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="protein_floor_g">Protein Min (g)</Label>
              <Input
                id="protein_floor_g"
                type="number"
                value={proteinFloor}
                onChange={(e) => setProteinFloor(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kcal_bike_min">Radtag Min</Label>
              <Input
                id="kcal_bike_min"
                type="number"
                value={kcalBikeMin}
                onChange={(e) => setKcalBikeMin(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kcal_bike_max">Radtag Max</Label>
              <Input
                id="kcal_bike_max"
                type="number"
                value={kcalBikeMax}
                onChange={(e) => setKcalBikeMax(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="protein_target_min_g">Protein Ziel Min</Label>
              <Input
                id="protein_target_min_g"
                type="number"
                value={proteinMin}
                onChange={(e) => setProteinMin(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="protein_target_max_g">Protein Ziel Max</Label>
              <Input
                id="protein_target_max_g"
                type="number"
                value={proteinMax}
                onChange={(e) => setProteinMax(e.target.value)}
                required
              />
            </div>
          </CardContent>
        </Card>

        {/* Küche & Einkauf */}
        <Card>
          <CardHeader>
            <CardTitle>Küche, Supermarkt &amp; Google Notizen</CardTitle>
            <CardDescription>
              Direkt-URL für den 1-Klick-Einkaufslisten-Transfer &amp;
              Abteilungs-Laufweg.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="google_keep_list_url">
                Google Notizen Einkaufslisten-URL
              </Label>
              <Input
                id="google_keep_list_url"
                type="url"
                placeholder="https://keep.google.com/#LIST/..."
                value={googleKeepUrl}
                onChange={(e) => setGoogleKeepUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="supermarket_name">Stamm-Supermarkt</Label>
              <Input
                id="supermarket_name"
                value={supermarketName}
                onChange={(e) => setSupermarketName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="aisles">
                Abteilungsreihenfolge (1 Zeile pro Abteilung)
              </Label>
              <Textarea
                id="aisles"
                rows={4}
                value={aislesText}
                onChange={(e) => setAislesText(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Hinweise & Theme */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>
              Medizinische/Orthopädische Hinweise, Equipment &amp; Design
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="space-y-1.5 lg:col-span-1">
              <Label htmlFor="theme_preference">Theme-Standard</Label>
              <select
                id="theme_preference"
                value={themePref}
                onChange={(e) =>
                  setThemePref(e.target.value as ThemePreference)
                }
                className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
              >
                <option value="system">Systemstandard</option>
                <option value="light">Hell (Warmes Papier-Weiß)</option>
                <option value="dark">Dunkel (Tiefes Graphit)</option>
              </select>
            </div>
            <div className="space-y-1.5 lg:col-span-1">
              <Label htmlFor="equipment_notes">Verfügbares Equipment</Label>
              <Textarea
                id="equipment_notes"
                rows={3}
                value={equipmentNotes}
                onChange={(e) => setEquipmentNotes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 lg:col-span-1">
              <Label htmlFor="medical_orthopedic_notes">
                Medizinische &amp; Technik-Leitplanken
              </Label>
              <Textarea
                id="medical_orthopedic_notes"
                rows={3}
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={isPending}>
          <Save className="h-4 w-4" />
          {isPending ? "Speichert …" : "Einstellungen speichern"}
        </Button>
      </div>
    </form>
  );
}
